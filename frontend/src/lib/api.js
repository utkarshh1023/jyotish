import axios from 'axios'

/** The access token lives only in memory; the refresh token is an HttpOnly cookie that scripts cannot read. */
let token = null
let who = null // id of the signed-in person this page belongs to
/** The dashboard and the public site sign in separately. A page belongs to one of them from load to unload (see App). */
export const areaOf = (path) => (path === '/admin' || path.startsWith('/admin/') ? 'admin' : 'site')
export const AREA = areaOf(window.location.pathname)
let refreshing = null
let onSignedOut = () => {}

export const api = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1', withCredentials: true, headers: { 'X-Requested-With': 'web' } })

export const setSession = (s) => { token = s?.accessToken ?? null; who = s?.user.id ?? null }
const area = { params: { area: AREA } }
export const whenSignedOut = (fn) => { onSignedOut = fn }

export function refresh() {
  refreshing ??= api.post('/auth/refresh', null, { skipRefresh: true, ...area })
    .then((r) => {
      if (!r.data?.user) throw new Error('signed out') // 204: this browser holds no session
      // Someone else signed in from another tab: start over as them instead of sending this page's requests under their name.
      if (who && who !== r.data.user.id) { window.location.reload(); return new Promise(() => {}) }
      setSession(r.data)
      return r.data.user
    })
    .finally(() => { refreshing = null })
  return refreshing
}

api.interceptors.request.use((c) => {
  if (token) c.headers.Authorization = `Bearer ${token}`
  return c
})

api.interceptors.response.use((r) => r, async (error) => {
  const { config, response } = error
  if (response?.status === 401 && response.data?.code === 'UNAUTHENTICATED' && !config.skipRefresh) {
    try {
      await refresh()
    } catch {
      setSession(null)
      onSignedOut()
      return Promise.reject(error)
    }
    return api({ ...config, skipRefresh: true })
  }
  return Promise.reject(error)
})

export const get = (url, params) => api.get(url, { params }).then((r) => r.data)
export const post = (url, body) => api.post(url, body).then((r) => r.data)
export const put = (url, body) => api.put(url, body).then((r) => r.data)
export const patch = (url, body) => api.patch(url, body).then((r) => r.data)
export const del = (url) => api.delete(url).then((r) => r.data)

export const login = (body) => api.post('/auth/login', body, area).then((r) => r.data)
export const logout = () => api.post('/auth/logout', null, area)

export function message(error) {
  const d = error?.response?.data
  if (d?.fields && Object.keys(d.fields).length) return `${d.message}: ${Object.entries(d.fields).map(([k, v]) => `${k} ${v}`).join(', ')}`
  if (d?.message) return d.message
  return error?.response ? 'The server could not complete this. Please try again.' : 'Cannot reach the server. Check your connection and try again.'
}
