import { useState } from 'react'
import { del, patch, post, put } from '../../lib/api'
import { day, money, rupees, slugify, when, words } from '../../lib/format'
import { Area, Button, Check, Confirm, Dialog, Empty, Input, Load, Select, Status, Tabs } from '../../ui/kit'
import { ImageField, Listing, Table, Title, fromLocal, toLocal, useAct, useAdmin } from './parts'

const Facts = ({ rows }) => <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">{rows.filter(([, v]) => v != null && v !== '').map(([k, v]) => <div key={k} className="contents"><dt className="text-haze">{k}</dt><dd className="break-words whitespace-pre-line">{v}</dd></div>)}</dl>
const NEXT = { PENDING: ['CANCELLED'], CONFIRMED: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'], IN_PROGRESS: ['COMPLETED', 'CANCELLED'], NEEDS_RESCHEDULE: ['CANCELLED'] }

function BookingPanel({ id, close }) {
  const q = useAdmin(`bookings/${id}`), people = useAdmin('astrologers')
  const [move, setMove] = useState({ at: '', who: '' }), [notes, setNotes] = useState(null), [ask, setAsk] = useState(null)
  const status = useAct((s) => patch(`/admin/bookings/${id}/status`, { bookingStatus: s }), 'Booking updated'), notesSave = useAct(() => put(`/admin/bookings/${id}/notes`, { notes }), 'Notes saved')
  const shift = useAct(() => post(`/admin/bookings/${id}/reschedule`, { startsAt: fromLocal(move.at), astrologerId: Number(move.who || q.data.astrologerId) || null }), 'Time set and the customer notified', () => setMove({ at: '', who: '' }))
  return (
    <Dialog wide open onClose={close} title={`Booking #${id}`}><Load q={q}>{(b) => <div className="space-y-8">
      <div className="grid gap-8 md:grid-cols-2">
        <Facts rows={[['Service', b.serviceName], ['Status', <Status key="s" value={b.bookingStatus} />], ['Payment', words(b.paymentStatus)], ['Price', `${rupees(b.price)}${Number(b.discount) ? ` (${rupees(b.discount)} off${b.couponCode ? `, ${b.couponCode}` : ''})` : ''}`], ['Time', b.startsAt ? when(b.startsAt) : 'Not arranged'], ['Astrologer', b.astrologerName], ['Booked', when(b.createdAt)]]} />
        <Facts rows={[['Customer', b.fullName], ['Email', <a key="e" className="link" href={`mailto:${b.email}`}>{b.email}</a>], ['Phone', b.phone], ['Born', `${b.birthDate || b.dateOfBirth || ''} ${b.birthTime?.slice(0, 5) || ''}`], ['Birthplace', b.birthPlace], ['Qualification', b.qualification], ['Question', b.question]]} />
      </div>
      {(NEXT[b.bookingStatus] || []).length > 0 && <div className="flex flex-wrap gap-2">{NEXT[b.bookingStatus].map((s) => <Button key={s} size="sm" kind={s === 'CANCELLED' ? 'danger' : 'line'} busy={status.isPending} onClick={() => (s === 'CANCELLED' ? setAsk({ title: 'Cancel this booking?', text: 'The customer is told and the time is released. A paid booking is not refunded automatically; do that under Payments.', action: 'Cancel booking', run: () => status.mutate(s) }) : status.mutate(s))}>Mark {words(s).toLowerCase()}</Button>)}</div>}
      {['PENDING', 'CONFIRMED', 'NEEDS_RESCHEDULE'].includes(b.bookingStatus) && <form className="flex flex-wrap items-end gap-3 border-t border-line pt-6" onSubmit={(e) => { e.preventDefault(); shift.mutate() }}><Select label="Astrologer" value={move.who || b.astrologerId || ''} onChange={(e) => setMove({ ...move, who: e.target.value })} options={[['', 'Choose'], ...(people.data || []).filter((a) => a.active).map((a) => [a.id, a.name])]} /><Input label="Date and time (your timezone)" type="datetime-local" step={900} required value={move.at} onChange={(e) => setMove({ ...move, at: e.target.value })} /><Button type="submit" busy={shift.isPending}>Set time</Button></form>}
      <div className="border-t border-line pt-6"><Area label="Internal notes" hint="Only you can see these." maxLength={5000} value={notes ?? b.internalNotes ?? ''} onChange={(e) => setNotes(e.target.value)} /><Button size="sm" kind="line" className="mt-3" disabled={notes == null} busy={notesSave.isPending} onClick={() => notesSave.mutate()}>Save notes</Button></div>
      {b.payments.length > 0 && <Table rows={b.payments} columns={[['Payment', (p) => `${words(p.provider)} ${p.providerPaymentId || p.providerOrderId}`], ['Amount', (p) => money(p.amountMinor, p.currency)], ['Status', (p) => <Status value={p.status} />]]} />}
    </div>}</Load><Confirm ask={ask} onClose={() => setAsk(null)} /></Dialog>
  )
}

function ManualBooking({ close }) {
  const services = useAdmin('services'), people = useAdmin('astrologers')
  const [f, setF] = useState({ fullName: '', email: '', phone: '', dateOfBirth: '', birthTime: '', birthPlace: '', question: '', serviceId: '', astrologerId: '', at: '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const m = useAct(() => { const { at, ...r } = f; return post('/admin/bookings', { ...r, serviceId: Number(f.serviceId), astrologerId: f.astrologerId ? Number(f.astrologerId) : null, startsAt: fromLocal(at) }) }, 'Booking created', close)
  return <Dialog wide open onClose={close} title="New booking"><form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); m.mutate() }}>
    <Select label="Service" required value={f.serviceId} onChange={set('serviceId')} options={[['', 'Choose'], ...(services.data || []).filter((s) => s.active).map((s) => [s.id, `${s.title}, ${rupees(s.price)}`])]} /><Input label="Customer name" required value={f.fullName} onChange={set('fullName')} /><Input label="Email" type="email" required value={f.email} onChange={set('email')} /><Input label="Phone" required value={f.phone} onChange={set('phone')} /><Input label="Birth date" type="date" required value={f.dateOfBirth} onChange={set('dateOfBirth')} /><Input label="Birth time" type="time" required value={f.birthTime} onChange={set('birthTime')} /><Input label="Birthplace" required value={f.birthPlace} onChange={set('birthPlace')} /><Select label="Astrologer" value={f.astrologerId} onChange={set('astrologerId')} options={[['', 'Decide later'], ...(people.data || []).filter((a) => a.active).map((a) => [a.id, a.name])]} /><Input label="Date and time" type="datetime-local" step={900} hint="Needs an astrologer too. You may book outside working hours." value={f.at} onChange={set('at')} /><Area className="sm:col-span-2" label="Question" required value={f.question} onChange={set('question')} />
    <p className="text-haze sm:col-span-2">The booking stays pending until a real payment arrives. The customer is emailed.</p><Button type="submit" busy={m.isPending}>Create booking</Button></form></Dialog>
}

export function Bookings() {
  const [open, setOpen] = useState(null), [add, setAdd] = useState(false)
  const services = useAdmin('services'), people = useAdmin('astrologers')
  return <><Title action={<Button onClick={() => setAdd(true)}>New booking</Button>}>Bookings</Title>
    <Listing path="bookings" search="Name, email, phone or number" onOpen={(r) => setOpen(r.id)} filters={[['status', 'Status', ['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'NEEDS_RESCHEDULE']], ['payment', 'Payment', ['PENDING', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED', 'NOT_REQUIRED']], ['serviceId', 'Service', (services.data || []).map((s) => [s.id, s.title])], ['astrologerId', 'Astrologer', (people.data || []).map((a) => [a.id, a.name])], ['from', 'From', 'date'], ['to', 'To', 'date']]}
      columns={[['Number', (r) => `#${r.id}`], ['Customer', (r) => r.fullName], ['Service', (r) => r.serviceName], ['Time', (r) => (r.startsAt ? when(r.startsAt) : <span className="text-haze">Not arranged</span>)], ['Price', (r) => rupees(r.price)], ['Payment', (r) => words(r.paymentStatus)], ['Status', (r) => <Status value={r.bookingStatus} />]]} />
    {open && <BookingPanel id={open} close={() => setOpen(null)} />}{add && <ManualBooking close={() => setAdd(false)} />}</>
}

function PaymentPanel({ id, close }) {
  const q = useAdmin(`payments/${id}`)
  const [amount, setAmount] = useState(''), [reason, setReason] = useState(''), [ask, setAsk] = useState(null)
  const refund = useAct(() => post(`/admin/payments/${id}/refund`, { reason, ...(amount && { amountMinor: Math.round(Number(amount) * 100) }) }), 'Refund sent to the payment provider', () => { setAmount(''); setReason('') }), check = useAct(() => post(`/admin/payments/${id}/reconcile`), 'Checked with the payment provider')
  return <Dialog wide open onClose={close} title={`Payment #${id}`}><Load q={q}>{(p) => { const left = p.amountMinor - p.refundedMinor; return <div className="space-y-6">
    <Facts rows={[['Status', <Status key="s" value={p.status} />], ['Amount', money(p.amountMinor, p.currency)], ['Refunded', p.refundedMinor ? money(p.refundedMinor, p.currency) : null], ['Provider', words(p.provider)], ['Order reference', p.providerOrderId], ['Payment reference', p.providerPaymentId], ['Customer', `${p.fullName}, ${p.email}`], ['Booking', `#${p.bookingId}, ${p.serviceName}, ${words(p.bookingStatus).toLowerCase()}`], ['Started', when(p.createdAt)], ['Paid', when(p.paidAt)]]} />
    <Button size="sm" kind="line" busy={check.isPending} onClick={() => check.mutate()}>Check with provider</Button>
    {['SUCCESS', 'PARTIALLY_REFUNDED'].includes(p.status) && <form className="grid gap-4 border-t border-line pt-6 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); setAsk({ title: 'Send this refund?', text: `${amount ? money(Math.round(amount * 100), p.currency) : money(left, p.currency)} goes back to ${p.fullName} through ${words(p.provider)}. This cannot be undone.`, action: 'Refund', run: () => refund.mutate() }) }}><Input label={`Amount (${p.currency})`} type="number" step="0.01" min="0.01" max={left / 100} placeholder={(left / 100).toFixed(2)} hint="Leave empty to refund everything that is left" value={amount} onChange={(e) => setAmount(e.target.value)} /><Input label="Reason" required maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} /><Button type="submit" kind="danger" busy={refund.isPending} className="justify-self-start">Refund</Button></form>}
    {p.refunds.length > 0 && <Table rows={p.refunds} columns={[['Refund', (r) => money(r.amountMinor, p.currency)], ['Status', (r) => <Status value={r.status === 'PROCESSED' ? 'SUCCESS' : r.status}>{words(r.status)}</Status>], ['Reason', (r) => r.reason], ['Date', (r) => when(r.processedAt || r.createdAt)]]} />}
  </div> }}</Load><Confirm ask={ask} onClose={() => setAsk(null)} /></Dialog>
}

const RAZORPAY = {
  OFF: ['Razorpay is off', 'Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to the server settings and restart it. Until then customers cannot pay online.'],
  TEST: ['Razorpay is on, in test mode', 'The keys work. Payments are only simulated and no money moves.'],
  LIVE: ['Razorpay is on', 'The keys work. Customers pay real money.'],
  REJECTED: ['Razorpay refused the keys', 'Copy the key ID and secret again as one pair, then restart the server.'],
  UNREACHABLE: ['Razorpay did not answer', 'The keys could not be checked. Reload this page in a minute.'],
}
function RazorpayState() {
  const q = useAdmin('payments/setup')
  if (!q.data) return null
  const [title, text] = RAZORPAY[q.data.state], good = ['TEST', 'LIVE'].includes(q.data.state)
  return <div className="panel mb-6 p-4"><p className={good ? 'font-semibold text-leaf' : 'font-semibold text-rose'}>{title}</p><p className="text-haze">{text}{good && !q.data.webhook && ' The webhook secret is not set: fine on your own computer, needed once the site is online.'}</p></div>
}

export function Payments() {
  const [open, setOpen] = useState(null)
  return <><Title action={<Button kind="line" to="/admin/reports">Export</Button>}>Payments</Title><RazorpayState /><Listing path="payments" search="Name, email or reference" onOpen={(r) => setOpen(r.id)} filters={[['status', 'Status', ['CREATED', 'PENDING', 'SUCCESS', 'FAILED', 'REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED']], ['provider', 'Provider', ['RAZORPAY', 'STRIPE']], ['from', 'From', 'date'], ['to', 'To', 'date']]}
    columns={[['Number', (r) => `#${r.id}`], ['Customer', (r) => r.fullName], ['Service', (r) => r.serviceName], ['Amount', (r) => money(r.amountMinor, r.currency)], ['Provider', (r) => words(r.provider)], ['Date', (r) => when(r.paidAt || r.createdAt)], ['Status', (r) => <Status value={r.status} />]]} />{open && <PaymentPanel id={open} close={() => setOpen(null)} />}</>
}

function CustomerPanel({ id, close }) {
  const q = useAdmin(`customers/${id}`)
  const [ask, setAsk] = useState(null)
  const active = useAct((a) => patch(`/admin/customers/${id}/active`, { active: a }), 'Account updated'), erase = useAct(() => post(`/admin/customers/${id}/erase`), 'Personal data erased', close)
  return <Dialog wide open onClose={close} title="Customer"><Load q={q}>{(u) => <div className="space-y-6">
    <Facts rows={[['Name', u.fullName], ['Email', u.email], ['Phone', u.phone], ['Joined', day(u.createdAt)], ['Account', <Status key="a" value={u.active ? 'ACTIVE' : 'INACTIVE'} />], ['Asked for deletion', u.deletionRequestedAt && when(u.deletionRequestedAt)]]} />
    <div className="flex flex-wrap gap-2"><Button size="sm" kind="line" onClick={() => active.mutate(!u.active)}>{u.active ? 'Deactivate' : 'Reactivate'}</Button>{u.deletionRequestedAt && u.active && <Button size="sm" kind="danger" onClick={() => setAsk({ title: 'Erase this customer’s personal data?', text: 'Charts, conversations, reports and contact details are removed for good. Payment records stay, without a name.', action: 'Erase data', run: () => erase.mutate() })}>Erase personal data</Button>}</div>
    <Table rows={u.bookings} empty="No bookings" columns={[['Booking', (b) => `#${b.id} ${b.serviceName}`], ['Status', (b) => <Status value={b.bookingStatus} />], ['Price', (b) => rupees(b.price)], ['Date', (b) => day(b.createdAt)]]} />
    {u.payments.length > 0 && <Table rows={u.payments} columns={[['Payment', (p) => money(p.amountMinor, p.currency)], ['Status', (p) => <Status value={p.status} />], ['Date', (p) => day(p.paidAt)]]} />}
    {u.support.length > 0 && <Table rows={u.support} columns={[['Message', (m) => m.message], ['Date', (m) => day(m.createdAt)]]} />}
    <p className="text-haze">Birth charts and AI conversations are private to the customer and are not shown here.</p>
  </div>}</Load><Confirm ask={ask} onClose={() => setAsk(null)} /></Dialog>
}

export function Customers() {
  const [open, setOpen] = useState(null), [tab, setTab] = useState('people')
  const drop = useAct((id) => del(`/admin/subscribers/${id}`), 'Removed from the newsletter')
  const done = useAct((id) => patch(`/admin/messages/${id}/handled`), 'Marked as answered')
  return <><Title>Customers</Title><div className="mb-5"><Tabs label="Show" value={tab} onChange={setTab} options={[['people', 'People'], ['messages', 'Messages'], ['letters', 'Newsletter']]} /></div>
    {tab === 'letters' ? <><p className="mb-4 max-w-2xl text-haze">People who asked for the newsletter. Export them under Reports, and remove anyone who writes to be taken off.</p><Listing key="n" path="subscribers" search="Email" empty="No subscribers yet" columns={[['Email', (r) => r.email], ['Language', (r) => (r.language === 'hi' ? 'Hindi' : 'English')], ['Joined', (r) => when(r.createdAt)], ['', (r) => <Button size="sm" kind="line" onClick={() => drop.mutate(r.id)}>Remove</Button>]]} /></> : tab === 'people' ? <Listing key="p" path="customers" search="Name, email or phone" onOpen={(r) => setOpen(r.id)} filters={[['active', 'Account', [['true', 'Active'], ['false', 'Inactive']]], ['deletionRequested', 'Deletion', [['true', 'Requested']]]]} columns={[['Name', (r) => r.fullName], ['Email', (r) => r.email], ['Phone', (r) => r.phone], ['Bookings', (r) => r.bookings], ['Joined', (r) => day(r.createdAt)], ['Account', (r) => <Status value={r.active ? 'ACTIVE' : 'INACTIVE'} />]]} />
      : <Listing key="m" path="messages" filters={[['handled', 'Show', [['false', 'Waiting'], ['true', 'Answered']]]]} empty="No messages" columns={[['From', (r) => <>{r.name}<br /><a className="link" href={`mailto:${r.email}`}>{r.email}</a></>], ['Message', (r) => <p className="max-w-xl whitespace-pre-line">{r.message}</p>], ['Date', (r) => when(r.createdAt)], ['', (r) => (r.handled ? <Status value="SUCCESS">Answered</Status> : <Button size="sm" kind="line" onClick={() => done.mutate(r.id)}>Mark answered</Button>)]]} />}
    {open && <CustomerPanel id={open} close={() => setOpen(null)} />}</>
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
function AstrologerForm({ initial, close }) {
  const [f, setF] = useState(initial)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const m = useAct(() => { const body = { ...f, experienceYears: f.experienceYears === '' || f.experienceYears == null ? null : Number(f.experienceYears) }; return f.id ? put(`/admin/astrologers/${f.id}`, body) : post('/admin/astrologers', body) }, 'Astrologer saved', close)
  const hour = (i, k, v) => setF({ ...f, hours: f.hours.map((h, j) => (j === i ? { ...h, [k]: v } : h)) })
  return <Dialog wide open onClose={close} title={f.id ? f.name : 'New astrologer'}><form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); m.mutate() }}>
    <Input label="Name" required value={f.name} onChange={set('name')} /><Input label="Years of practice" type="number" min="0" max="80" value={f.experienceYears ?? ''} onChange={set('experienceYears')} /><Input label="Languages" value={f.languages || ''} onChange={set('languages')} /><Input label="Specialities, separated by commas" value={f.specialities || ''} onChange={set('specialities')} /><Area className="sm:col-span-2" label="About" value={f.bio || ''} onChange={set('bio')} /><ImageField label="Photo" value={f.photoUrl} onChange={(photoUrl) => setF({ ...f, photoUrl })} /><Input label="Timezone" required value={f.timezone} onChange={set('timezone')} />
    <fieldset className="sm:col-span-2"><legend className="mb-2 font-medium">Working hours</legend><p className="mb-3 text-haze">Customers can only pick times inside these hours. With no hours, bookings are taken without a time.</p>{f.hours.map((h, i) => <div key={i} className="mb-2 flex flex-wrap items-center gap-2"><select aria-label="Day" className="field w-auto" value={h.weekday} onChange={(e) => hour(i, 'weekday', Number(e.target.value))}>{DAYS.map((d, j) => <option key={d} value={j + 1}>{d}</option>)}</select><input aria-label="Starts" type="time" className="field w-auto" value={h.startTime.slice(0, 5)} onChange={(e) => hour(i, 'startTime', e.target.value)} />to<input aria-label="Ends" type="time" className="field w-auto" value={h.endTime.slice(0, 5)} onChange={(e) => hour(i, 'endTime', e.target.value)} /><Button size="sm" kind="line" onClick={() => setF({ ...f, hours: f.hours.filter((_, j) => j !== i) })}>Remove</Button></div>)}<Button size="sm" kind="line" onClick={() => setF({ ...f, hours: [...f.hours, { weekday: Math.min(7, (f.hours.at(-1)?.weekday || 0) + 1), startTime: f.hours.at(-1)?.startTime || '10:00', endTime: f.hours.at(-1)?.endTime || '18:00' }] })}>Add hours</Button></fieldset>
    <Check label="Active" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /><Button type="submit" busy={m.isPending} className="justify-self-end">Save astrologer</Button></form></Dialog>
}
export function Astrologers() {
  const q = useAdmin('astrologers')
  const [open, setOpen] = useState(null)
  return <><Title action={<Button onClick={() => setOpen({ name: '', timezone: 'Asia/Kolkata', active: true, hours: [] })}>Add astrologer</Button>}>Astrologers</Title><Load q={q}>{(l) => <Table rows={l} onOpen={setOpen} empty="Add the first astrologer to offer time slots" columns={[['Name', (r) => r.name], ['Languages', (r) => r.languages], ['Hours', (r) => (r.hours.length ? `${new Set(r.hours.map((h) => h.weekday)).size} days a week` : 'None set')], ['Status', (r) => <Status value={r.active ? 'ACTIVE' : 'INACTIVE'} />]]} />}</Load>{open && <AstrologerForm initial={open} close={() => setOpen(null)} />}</>
}

function ServiceForm({ initial, close }) {
  const [f, setF] = useState(initial), [ask, setAsk] = useState(null)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const num = (v) => (v === '' || v == null ? null : Number(v))
  const m = useAct(() => { const b = { ...f, listPrice: num(f.listPrice), listPriceUsd: num(f.listPriceUsd), discountPercent: num(f.discountPercent) || 0, duration: num(f.duration), sortOrder: num(f.sortOrder) || 0 }; return f.id ? put(`/admin/services/${f.id}`, b) : post('/admin/services', b) }, 'Service saved. The website shows it now.', close)
  const remove = useAct(() => del(`/admin/services/${f.id}`), 'Service deleted', close)
  return <Dialog wide open onClose={close} title={f.id ? f.title : 'New service'}><form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); m.mutate() }}>
    <Input label="Name" required maxLength={190} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value, ...(!f.id && { slug: slugify(e.target.value) }) })} /><Input label="Short address name" required value={f.slug} onChange={set('slug')} /><Area className="sm:col-span-2" label="Description" required value={f.description} onChange={set('description')} /><Area className="sm:col-span-2" rows={7} label="Details for its own page" hint="What the session covers. Start a line with - for a list, or with ## for a small heading." value={f.details || ''} onChange={set('details')} /><Input label="Category" required value={f.category} onChange={set('category')} /><Select label="Delivered as" value={f.deliveryType} onChange={set('deliveryType')} options={[['LIVE', 'Live consultation'], ['REPORT', 'Written report']]} />
    <Input label="Price in rupees" type="number" min="0" step="0.01" required value={f.listPrice} onChange={set('listPrice')} /><Input label="Price in US dollars" type="number" min="0.5" step="0.01" hint="Needed for international card payments" value={f.listPriceUsd ?? ''} onChange={set('listPriceUsd')} /><Input label="Discount, percent" type="number" min="0" max="100" value={f.discountPercent} onChange={set('discountPercent')} /><Input label="Length in minutes" type="number" min="15" max="480" step="15" required value={f.duration} onChange={set('duration')} /><ImageField label="Picture" value={f.imageUrl} onChange={(imageUrl) => setF({ ...f, imageUrl })} /><Input label="Order in lists" type="number" value={f.sortOrder} onChange={set('sortOrder')} />
    <Check label="Open for booking" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /><Check label="Show on the home page" checked={f.featured} onChange={(e) => setF({ ...f, featured: e.target.checked })} />
    <div className="flex justify-between sm:col-span-2">{f.id ? <Button kind="danger" onClick={() => setAsk({ title: `Delete ${f.title}?`, text: 'It disappears from the website. Past bookings keep its name and price.', action: 'Delete service', run: () => remove.mutate() })}>Delete</Button> : <span />}<Button type="submit" busy={m.isPending}>Save service</Button></div></form><Confirm ask={ask} onClose={() => setAsk(null)} /></Dialog>
}
export function Services() {
  const q = useAdmin('services')
  const [open, setOpen] = useState(null)
  return <><Title action={<Button onClick={() => setOpen({ title: '', slug: '', description: '', details: '', category: 'Consultation', listPrice: '', listPriceUsd: '', discountPercent: 0, duration: 60, imageUrl: '', deliveryType: 'LIVE', featured: false, sortOrder: 0, active: true })}>Add service</Button>}>Services</Title><Load q={q}>{(l) => <Table rows={l} onOpen={setOpen} columns={[['Service', (r) => r.title], ['Category', (r) => r.category], ['Price', (r) => <>{rupees(r.price)}{r.discountPercent > 0 && <span className="text-haze"> ({r.discountPercent}% off)</span>}</>], ['USD', (r) => (r.priceUsd != null ? `$${r.priceUsd}` : '–')], ['Length', (r) => `${r.duration} min`], ['Home page', (r) => (r.featured ? 'Yes' : 'No')], ['Status', (r) => <Status value={r.active ? 'ACTIVE' : 'INACTIVE'} />]]} />}</Load>{open && <ServiceForm initial={open} close={() => setOpen(null)} />}</>
}

function CouponForm({ initial, close }) {
  const services = useAdmin('services')
  const [f, setF] = useState({ ...initial, at: toLocal(initial.expiresAt) }), [ask, setAsk] = useState(null)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const m = useAct(() => { const b = { code: f.code, kind: f.kind, amount: Number(f.amount), minPurchase: Number(f.minPurchase || 0), serviceId: f.serviceId ? Number(f.serviceId) : null, usageLimit: f.usageLimit ? Number(f.usageLimit) : null, expiresAt: fromLocal(f.at), active: f.active }; return f.id ? put(`/admin/coupons/${f.id}`, b) : post('/admin/coupons', b) }, 'Coupon saved', close), remove = useAct(() => del(`/admin/coupons/${f.id}`), 'Coupon deleted', close)
  return <Dialog open onClose={close} title={f.id ? f.code : 'New coupon'}><form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); m.mutate() }}><Input label="Code" required value={f.code} onChange={set('code')} /><Select label="Type" value={f.kind} onChange={set('kind')} options={[['PERCENT', 'Percent off'], ['FIXED', 'Rupees off']]} /><Input label={f.kind === 'PERCENT' ? 'Percent' : 'Rupees'} type="number" min="0.01" max={f.kind === 'PERCENT' ? 100 : undefined} step="0.01" required value={f.amount} onChange={set('amount')} /><Input label="Smallest purchase" type="number" min="0" value={f.minPurchase} onChange={set('minPurchase')} /><Select label="Service" value={f.serviceId || ''} onChange={set('serviceId')} options={[['', 'Any service'], ...(services.data || []).map((s) => [s.id, s.title])]} /><Input label="Total uses allowed" type="number" min="1" value={f.usageLimit || ''} onChange={set('usageLimit')} /><Input label="Expires" type="datetime-local" value={f.at} onChange={set('at')} /><Check label="Active" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /><div className="flex justify-between sm:col-span-2">{f.id ? <Button kind="danger" onClick={() => setAsk({ title: `Delete ${f.code}?`, text: 'Bookings that used it keep their discount.', action: 'Delete coupon', run: () => remove.mutate() })}>Delete</Button> : <span />}<Button type="submit" busy={m.isPending}>Save coupon</Button></div></form><Confirm ask={ask} onClose={() => setAsk(null)} /></Dialog>
}
export function Coupons() {
  const q = useAdmin('coupons')
  const [open, setOpen] = useState(null)
  return <><Title action={<Button onClick={() => setOpen({ code: '', kind: 'PERCENT', amount: 10, minPurchase: 0, active: true })}>Add coupon</Button>}>Coupons</Title><Load q={q} empty={<div className="panel"><Empty title="No coupons yet">Create one to offer a discount.</Empty></div>}>{(l) => <Table rows={l} onOpen={setOpen} columns={[['Code', (r) => r.code], ['Discount', (r) => (r.kind === 'PERCENT' ? `${Number(r.amount)}%` : rupees(r.amount))], ['Used', (r) => `${r.usedCount}${r.usageLimit ? ` of ${r.usageLimit}` : ''}`], ['Service', (r) => r.serviceName || 'Any'], ['Expires', (r) => day(r.expiresAt) || 'Never'], ['Status', (r) => <Status value={r.active ? 'ACTIVE' : 'INACTIVE'} />]]} />}</Load>{open && <CouponForm initial={open} close={() => setOpen(null)} />}</>
}
