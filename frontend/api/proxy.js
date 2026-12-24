// Serves the API from the site's own address, so sign-in cookies stay first-party and no CORS setup is needed.
// Vercel settings: BACKEND_URL (https://your-backend) and PROXY_SECRET (same value as on the backend).
export const config = { runtime: 'edge' }

const PASS = ['authorization', 'content-type', 'cookie', 'x-requested-with', 'user-agent', 'accept', 'x-razorpay-signature', 'x-razorpay-event-id', 'stripe-signature']

export default async function handler(request) {
  const backend = process.env.BACKEND_URL
  if (!backend) return Response.json({ code: 'NOT_CONFIGURED', message: 'The server is not connected yet.', fields: {} }, { status: 503 })
  const url = new URL(request.url)
  const path = url.searchParams.get('__p') || ''
  if (path.includes('..')) return new Response(null, { status: 400 })
  url.searchParams.delete('__p')
  const headers = new Headers()
  for (const name of PASS) if (request.headers.has(name)) headers.set(name, request.headers.get(name))
  headers.set('x-client-ip', (request.headers.get('x-real-ip') || '').trim())
  headers.set('x-proxy-secret', process.env.PROXY_SECRET || '')
  try {
    const answer = await fetch(`${backend.replace(/\/$/, '')}/api/v1/${path}?${url.searchParams}`, {
      method: request.method,
      headers,
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer(),
      redirect: 'manual',
    })
    const out = new Headers(answer.headers)
    for (const name of ['content-encoding', 'content-length', 'transfer-encoding']) out.delete(name)
    return new Response(answer.body, { status: answer.status, headers: out })
  } catch {
    return Response.json({ code: 'UNREACHABLE', message: 'The server is not responding. Please try again in a moment.', fields: {} }, { status: 502 })
  }
}
