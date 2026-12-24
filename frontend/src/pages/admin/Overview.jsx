import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, Bot, CalendarCheck, CalendarX, CheckCircle2, Circle, Clock, UserPlus, Users } from 'lucide-react'
import { get } from '../../lib/api'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { indiaDate, money, rupees } from '../../lib/format'
import { Load } from '../../ui/kit'
import { Table, Title, useAdmin } from './parts'

function range(key, custom) {
  const today = indiaDate()
  return { today: [today, today], 7: [indiaDate(-6), today], 30: [indiaDate(-29), today], month: [`${today.slice(0, 8)}01`, today], year: [`${today.slice(0, 4)}-01-01`, today], custom }[key]
}

function Chart({ title, data, format = String, bar }) {
  const rows = data.map((d) => ({ ...d, value: Number(d.value) }))
  const axes = <><CartesianGrid vertical={false} stroke="var(--color-line)" /><XAxis dataKey="period" tick={{ fill: 'var(--color-haze)', fontSize: 13 }} tickLine={false} axisLine={false} minTickGap={24} /><YAxis width={64} allowDecimals={false} tick={{ fill: 'var(--color-haze)', fontSize: 13 }} tickLine={false} axisLine={false} tickFormatter={format} /><Tooltip cursor={{ fill: 'var(--color-dusk)', stroke: 'var(--color-line)' }} contentStyle={{ background: 'var(--color-ink)', border: '1px solid var(--color-line)', borderRadius: 12 }} labelStyle={{ color: 'var(--color-moon)' }} itemStyle={{ color: 'var(--color-moon)' }} formatter={(v) => [format(v), title]} /></>
  return <figure className="panel p-6"><figcaption className="mb-3 font-semibold">{title}</figcaption>{rows.length ? <div className="h-60"><ResponsiveContainer>{bar ? <BarChart data={rows}>{axes}<Bar dataKey="value" fill="var(--color-violet)" radius={[6, 6, 0, 0]} maxBarSize={36} isAnimationActive={false} /></BarChart> : <AreaChart data={rows}>{axes}<defs><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--color-gold)" stopOpacity=".42" /><stop offset="1" stopColor="var(--color-gold)" stopOpacity="0" /></linearGradient></defs><Area type="monotone" dataKey="value" stroke="var(--color-gold)" strokeWidth={2.5} fill="url(#gold)" fillOpacity={1} dot={rows.length < 3} isAnimationActive={false} /></AreaChart>}</ResponsiveContainer></div> : <p className="grid h-60 place-items-center text-haze">No records in this period</p>}</figure>
}

/** What is still missing before the public site shows everything it can. Each line is checked against real data. */
function Setup() {
  const people = useAdmin('astrologers'), services = useAdmin('services'), pay = useAdmin('payments/setup'), mail = useAdmin('notifications/setup'), site = useQuery({ queryKey: ['site'], queryFn: () => get('/public/site') })
  if (!people.data || !services.data || !pay.data || !mail.data || !site.data) return null
  const s = site.data.site, h = site.data.homepage, closed = services.data.filter((x) => !x.active).length
  const list = [[people.data.some((a) => a.active), 'Add your astrologer profile and photo', 'astrologers'], [people.data.some((a) => a.active && a.hours.length), 'Set working hours so customers can pick a time', 'astrologers'], [closed === 0, `Set a price and open ${closed} closed ${closed === 1 ? 'service' : 'services'}`, 'services'], [h.testimonials.length > 0, 'Add testimonials from real clients', 'website'], [!!s.email, 'Add a contact email', 'settings'], [!!s.refundPolicy, 'Write a refund policy', 'settings'], [['TEST', 'LIVE'].includes(pay.data.state), 'Connect Razorpay', 'payments'], [mail.data.via !== 'OFF', 'Connect email for booking confirmations', 'notifications']]
  const done = list.filter(([ok]) => ok).length
  if (done === list.length) return null
  return (
    <section className="panel mb-6 p-6"><div className="flex flex-wrap items-baseline justify-between gap-3"><h2 className="!text-2xl">Finish setting up</h2><p className="text-haze">{done} of {list.length} done</p></div>
      <div className="mt-4 h-1.5 rounded-full bg-line"><div className="h-full rounded-full bg-gold" style={{ width: `${(done / list.length) * 100}%` }} /></div>
      <ul className="mt-4 grid gap-x-8 md:grid-cols-2">{list.map(([ok, text, to]) => <li key={text}>{ok ? <span className="flex min-h-11 items-center gap-3 text-haze"><CheckCircle2 className="size-5 shrink-0 text-leaf" aria-label="Done" />{text}</span> : <Link to={`/admin/${to}`} className="group flex min-h-11 items-center gap-3 hover:text-gold"><Circle className="size-5 shrink-0 text-haze" aria-label="To do" />{text}<ArrowRight className="size-4 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden /></Link>}</li>)}</ul>
    </section>
  )
}

export default function Overview() {
  const [key, setKey] = useState('30'), [custom, setCustom] = useState([indiaDate(-29), indiaDate()])
  const [from, to] = range(key, custom)
  const q = useAdmin('dashboard', { from, to })
  return (
    <>
      <Title action={<div className="flex flex-wrap items-center gap-2"><select aria-label="Period" className="field w-auto" value={key} onChange={(e) => setKey(e.target.value)}>{[['today', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['month', 'This month'], ['year', 'This year'], ['custom', 'Custom dates']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>{key === 'custom' && custom.map((d, i) => <input key={i} aria-label={i ? 'To' : 'From'} type="date" className="field w-auto" value={d} onChange={(e) => e.target.value && setCustom(custom.map((x, j) => (j === i ? e.target.value : x)))} />)}</div>}>Overview</Title>
      <Setup />
      <Load q={q}>{(d) => {
        const sum = (l, k, c) => Number(l.find((x) => x.currency === c)?.[k] || 0), currencies = [...new Set(['INR', ...d.money.map((m) => m.currency), ...d.refunds.map((m) => m.currency)])]
        const all = (k) => currencies.map((c) => money(k(c), c)).join(' + ')
        const paid = d.money.reduce((n, m) => n + m.payments, 0)
        const tiles = [['Bookings', d.bookings.total, CalendarCheck, '#a78bfa'], ['Pending', d.bookings.pending, Clock, '#d6b36a'], ['Completed', d.bookings.completed, CheckCircle2, '#8fd9b2'], ['Cancelled', d.bookings.cancelled, CalendarX, '#f598a3'], ['New customers', d.customers.fresh, UserPlus, '#7fb2ff'], ['All customers', d.customers.total, Users, '#f3a6c8'], ['AI answers', d.aiCalls, Bot, '#a78bfa']]
        const cash = [['Gross revenue', all((c) => sum(d.money, 'gross', c))], ['Refunds', all((c) => sum(d.refunds, 'total', c))], ['Successful payments', paid], ['Payments left open', d.openPayments], ['Bookings that paid', d.bookings.total ? `${Math.round((d.bookings.paid / d.bookings.total) * 100)}%` : '–']]
        const a = d.attention, todo = [[d.bookings.needsReschedule, 'paid bookings need a new time', 'bookings'], [a.messages, 'messages wait for a reply', 'customers'], [a.deletions, 'deletion requests wait', 'customers'], [a.failedNotifications, 'notifications failed this week', 'notifications'], [a.pendingRefunds, 'refunds are not confirmed yet', 'payments']].filter(([n]) => Number(n) > 0)
        return <div className="space-y-6">
          {todo.length > 0 && <ul className="panel border-gold/60 px-5 py-3">{todo.map(([n, s, to2]) => <li key={s} className="py-1"><Link className="link" to={`/admin/${to2}`}>{n} {s}</Link></li>)}</ul>}
          <section className="panel overflow-hidden bg-[radial-gradient(70%_140%_at_85%_0%,color-mix(in_srgb,var(--color-violet)_38%,transparent),transparent)] p-7 md:p-9"><p className="text-haze">Net revenue</p><p className="font-display text-[clamp(2.6rem,5vw,4.2rem)] leading-tight">{all((c) => sum(d.money, 'gross', c) - sum(d.refunds, 'total', c))}</p><dl className="mt-6 flex flex-wrap gap-x-12 gap-y-4">{cash.map(([l, v]) => <div key={l}><dt className="text-haze">{l}</dt><dd className="text-xl font-semibold tabular-nums">{v}</dd></div>)}</dl></section>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fit,minmax(9.500rem,1fr))]">{tiles.map(([l, v, Icon, c]) => <div key={l} className="panel p-5"><Icon className="size-6" style={{ color: `color-mix(in srgb, ${c} var(--art, 100%), #14183a)` }} aria-hidden /><dt className="mt-4 text-haze">{l}</dt><dd className="font-display text-3xl tabular-nums">{v}</dd></div>)}</dl>
          <div className="grid gap-6 xl:grid-cols-2"><Chart title="Revenue in rupees" data={d.revenueSeries} format={(v) => rupees(v)} /><Chart title="Bookings" data={d.bookingSeries} bar /><Chart title="New customers" data={d.customerSeries} bar /><div><h2 className="mb-3 font-sans !text-lg !font-semibold">Services in this period</h2><Table rows={d.services.map((s) => ({ ...s, id: s.name }))} empty="No bookings in this period" columns={[['Service', (r) => r.name], ['Bookings', (r) => r.bookings], ['Paid value', (r) => rupees(r.revenue)]]} /></div></div>
          <p className="text-haze">Days are counted in India time. Every figure is read from the database. Site traffic is not shown because no analytics service is connected.</p>
        </div>
      }}</Load>
    </>
  )
}
