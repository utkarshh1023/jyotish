import { useState } from 'react'
import { NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { del, get, message, post, put } from '../../lib/api'
import { useApp, useSeo } from '../../lib/app'
import { day, isFuture, money, rupees, when, words } from '../../lib/format'
import { PLANETS, name } from '../../lib/jyotish'
import { fromProfile, saveProfile, toRequest, useAstrologers } from '../../lib/data'
import { usePay, usePaymentMethods } from '../../lib/pay'
import BirthForm from '../../kundli/BirthForm'
import KundliView from '../../kundli/KundliView'
import { Button, Confirm, Dialog, Empty, Input, Load, Problem, Select, Status, cx } from '../../ui/kit'
import { Prose } from '../Ai'
import { SlotPicker } from '../Shop'
import Security from './Security'

const useProfiles = () => useQuery({ queryKey: ['profiles'], queryFn: () => get('/me/birth-profiles') })
const useBookings = () => useQuery({ queryKey: ['my-bookings'], queryFn: () => get('/me/bookings') })
const TOPICS = { personality: ['Personality', 'व्यक्तित्व'], career: ['Career', 'करियर'], marriage: ['Marriage', 'विवाह'], education: ['Education', 'शिक्षा'], finance: ['Finance', 'धन'], dasha: ['Dasha', 'दशा'], transit: ['Transits', 'गोचर'] }

function Overview() {
  const { t, user, lang, astrology } = useApp()
  const profiles = useProfiles(), bookings = useBookings()
  const p = profiles.data?.[0]
  const chart = useQuery({ queryKey: ['chart', p?.id, astrology.defaultAyanamsa], enabled: !!p, queryFn: () => post('/kundli/calculate', toRequest(fromProfile(p))) })
  const next = bookings.data?.filter((b) => isFuture(b.startsAt) && b.bookingStatus === 'CONFIRMED').at(-1)
  return (
    <div className="space-y-10"><h1 className="!text-4xl">{t('Namaste', 'नमस्ते')}, {user.fullName}</h1>
      {profiles.data && !p && <div className="border-l-2 border-gold pl-6"><h2 className="text-2xl">{t('Start with your birth details', 'जन्म विवरण से शुरू करें')}</h2><p className="mt-1 text-haze">{t('Your Kundli, reports and AI answers all use them.', 'कुंडली, रिपोर्ट और AI उत्तर इन्हीं पर आधारित हैं।')}</p><Button to="birth-details" className="mt-4">{t('Add birth details', 'जन्म विवरण जोड़ें')}</Button></div>}
      {chart.data && <div><h2 className="text-2xl">{t('Your running dasha', 'आपकी वर्तमान दशा')}</h2><div className="mt-4 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3">{chart.data.currentDasha.map((d, i) => <div key={i} className="bg-night p-5"><p className="text-haze">{[t('Mahadasha', 'महादशा'), t('Antardasha', 'अंतर्दशा'), t('Pratyantardasha', 'प्रत्यंतर')][i]}</p><p className="font-display text-2xl" style={{ color: PLANETS[d.lord].tint }}>{name(PLANETS[d.lord], lang)}</p><p className="text-haze">{t('until', 'तक')} {day(d.end, lang)}</p></div>)}</div></div>}
      <div><h2 className="text-2xl">{t('Next consultation', 'अगला परामर्श')}</h2>{next ? <p className="mt-2 text-lg">{next.serviceName}, {when(next.startsAt, lang)}</p> : <p className="mt-2 text-haze">{t('Nothing booked.', 'कोई बुकिंग नहीं।')} <NavLink className="link" to="/services">{t('See consultations', 'परामर्श देखें')}</NavLink></p>}</div>
    </div>
  )
}

function Profile() {
  const { t, user, setUser, setLang } = useApp()
  const [f, setF] = useState({ fullName: user.fullName, phone: user.phone, language: user.language }), [ask, setAsk] = useState(null)
  const save = useMutation({ mutationFn: () => put('/auth/me', f), onSuccess: (u) => { setUser(u); setLang(u.language); toast.success(t('Profile saved', 'प्रोफ़ाइल सहेजी गई')) }, onError: (e) => toast.error(message(e)) })
  const remove = useMutation({ mutationFn: (on) => (on ? post('/me/deletion-request') : del('/me/deletion-request')), onSuccess: (_, on) => setUser({ ...user, deletionRequested: on }), onError: (e) => toast.error(message(e)) })
  return (
    <div className="space-y-14">
      <form className="max-w-md space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate() }}><h1 className="!text-4xl">{t('My profile', 'मेरी प्रोफ़ाइल')}</h1><Input label={t('Email', 'ईमेल')} value={user.email} disabled /><Input label={t('Full name', 'पूरा नाम')} required maxLength={120} value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /><Input label={t('Phone', 'फ़ोन')} type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /><Select label={t('Language', 'भाषा')} value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })} options={[['en', 'English'], ['hi', 'हिंदी']]} /><Button type="submit" busy={save.isPending}>{t('Save profile', 'प्रोफ़ाइल सहेजें')}</Button></form>
      {user.role === 'CUSTOMER' && <div className="max-w-xl border-t border-line pt-8"><h2 className="text-2xl">{t('Delete my account', 'खाता हटाएँ')}</h2><p className="mt-2 text-haze">{user.deletionRequested ? t('Your request is with us. Your charts, conversations and personal details will be erased; payment records are kept as the law requires.', 'आपका अनुरोध मिल गया है। व्यक्तिगत जानकारी मिटा दी जाएगी; भुगतान रिकॉर्ड कानून अनुसार रखे जाएँगे।') : t('We erase your charts, conversations and personal details. Payment records are kept as the law requires.', 'हम आपकी कुंडली, बातचीत और व्यक्तिगत विवरण मिटा देते हैं। भुगतान रिकॉर्ड कानून अनुसार रखे जाते हैं।')}</p>{user.deletionRequested ? <Button kind="line" className="mt-4" onClick={() => remove.mutate(false)}>{t('Withdraw request', 'अनुरोध वापस लें')}</Button> : <Button kind="danger" className="mt-4" onClick={() => setAsk({ title: t('Ask us to delete your account?', 'खाता हटाने का अनुरोध करें?'), text: t('Once erased it cannot be brought back.', 'मिटाने के बाद वापस नहीं लाया जा सकता।'), action: t('Request deletion', 'अनुरोध करें'), run: () => remove.mutate(true) })}>{t('Request deletion', 'हटाने का अनुरोध')}</Button>}</div>}
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </div>
  )
}

function BirthDetails() {
  const { t } = useApp()
  const q = useProfiles(), cache = useQueryClient()
  const [adding, setAdding] = useState(false), [ask, setAsk] = useState(null)
  const done = () => { setAdding(false); cache.invalidateQueries({ queryKey: ['profiles'] }) }
  const add = useMutation({ mutationFn: saveProfile, onSuccess: done, onError: (e) => toast.error(message(e)) }), remove = useMutation({ mutationFn: (id) => del(`/me/birth-profiles/${id}`), onSuccess: done, onError: (e) => toast.error(message(e)) })
  return (
    <div><div className="flex flex-wrap items-center justify-between gap-4"><h1 className="!text-4xl">{t('Birth details', 'जन्म विवरण')}</h1><Button onClick={() => setAdding(true)}>{t('Add a person', 'व्यक्ति जोड़ें')}</Button></div>
      <div className="mt-8"><Load q={q} empty={<Empty title={t('No birth details yet', 'अभी कोई विवरण नहीं')}>{t('Add yourself first, then family members if you wish.', 'पहले अपना, फिर परिवार का विवरण जोड़ें।')}</Empty>}>{(l) => l.map((p) => <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-4"><div><b className="text-lg">{p.label}</b><p className="text-haze">{p.birthDate}, {p.birthTime.slice(0, 5)}, {p.place}</p></div><div className="flex gap-2"><Button kind="line" size="sm" to={`/dashboard/kundli?id=${p.id}`}>{t('Open Kundli', 'कुंडली खोलें')}</Button><Button kind="danger" size="sm" onClick={() => setAsk({ title: t(`Delete ${p.label}?`, `${p.label} हटाएँ?`), text: t('Saved reports stay in your account.', 'सहेजी रिपोर्ट बनी रहेंगी।'), action: t('Delete', 'हटाएँ'), run: () => remove.mutate(p.id) })}>{t('Delete', 'हटाएँ')}</Button></div></div>)}</Load></div>
      <Dialog open={adding} onClose={() => setAdding(false)} title={t('Add birth details', 'जन्म विवरण जोड़ें')}><BirthForm busy={add.isPending} action={t('Save', 'सहेजें')} onSubmit={(b) => add.mutate(b)} /></Dialog><Confirm ask={ask} onClose={() => setAsk(null)} />
    </div>
  )
}

function MyKundli() {
  const { t } = useApp()
  const q = useProfiles()
  const [id, setId] = useState(() => new URLSearchParams(location.search).get('id'))
  const p = q.data?.find((x) => String(x.id) === id) || q.data?.[0]
  const chart = useQuery({ queryKey: ['chart', p?.id], enabled: !!p, queryFn: () => post('/kundli/calculate', toRequest(fromProfile(p))) })
  return <Load q={q} empty={<Empty title={t('Add birth details first', 'पहले जन्म विवरण जोड़ें')}><Button to="/dashboard/birth-details" className="mt-4">{t('Add birth details', 'जन्म विवरण जोड़ें')}</Button></Empty>}>{(l) => <><h1 className="mb-6 !text-4xl">{t('My Kundli', 'मेरी कुंडली')}</h1>{l.length > 1 && <Select className="mb-8 max-w-sm" label={t('Person', 'व्यक्ति')} value={p.id} onChange={(e) => setId(e.target.value)} options={l.map((x) => [x.id, x.label])} />}<Load q={chart}>{(c) => <KundliView key={p.id} chart={c} birth={fromProfile(p)} />}</Load></>}</Load>
}

function Reports() {
  const { t, lang } = useApp()
  const q = useQuery({ queryKey: ['reports'], queryFn: () => get('/me/reports') }), profiles = useProfiles(), cache = useQueryClient()
  const [f, setF] = useState({ topic: 'personality', birthProfileId: '' }), [open, setOpen] = useState(null)
  const refresh = () => cache.invalidateQueries({ queryKey: ['reports'] })
  const make = useMutation({ mutationFn: () => post('/ai/report', { topic: f.topic, birthProfileId: Number(f.birthProfileId || profiles.data[0].id), language: lang }), onSuccess: (r) => { refresh(); setOpen({ ...r, topic: f.topic }) }, onError: (e) => toast.error(message(e)) })
  const remove = useMutation({ mutationFn: (id) => del(`/me/reports/${id}`), onSuccess: refresh })
  return (
    <div><h1 className="!text-4xl">{t('Reports and saved readings', 'रिपोर्ट और सहेजे फल')}</h1>
      {profiles.data?.length ? <form className="mt-6 flex flex-wrap items-end gap-4" onSubmit={(e) => { e.preventDefault(); make.mutate() }}><Select label={t('Subject', 'विषय')} value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} options={Object.entries(TOPICS).map(([k, v]) => [k, t(...v)])} /><Select label={t('Person', 'व्यक्ति')} value={f.birthProfileId || profiles.data[0].id} onChange={(e) => setF({ ...f, birthProfileId: e.target.value })} options={profiles.data.map((p) => [p.id, p.label])} /><Button type="submit" busy={make.isPending}>{make.isPending ? t('Writing, up to a minute…', 'लिखा जा रहा है…') : t('Create report', 'रिपोर्ट बनाएँ')}</Button></form> : <p className="mt-4 text-haze">{t('Add birth details to create a report.', 'रिपोर्ट के लिए जन्म विवरण जोड़ें।')}</p>}
      <div className="mt-8"><Load q={q} empty={<Empty title={t('No reports yet', 'अभी कोई रिपोर्ट नहीं')} />}>{(l) => l.map((r) => <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-4"><div><b>{t(...TOPICS[r.topic])}</b>{r.label && `, ${r.label}`}<p className="text-haze">{when(r.createdAt, lang)}</p></div><div className="flex gap-2"><Button size="sm" kind="line" onClick={() => setOpen(r)}>{t('Read', 'पढ़ें')}</Button><Button size="sm" kind="danger" onClick={() => remove.mutate(r.id)}>{t('Delete', 'हटाएँ')}</Button></div></div>)}</Load></div>
      <Dialog wide open={!!open} onClose={() => setOpen(null)} title={open && t(...TOPICS[open.topic])}>{open && <><Prose text={open.content} /><p className="mt-6 border-t border-line pt-4 text-haze">{t('Written by AI from your calculated chart. Interpretation, not certainty.', 'आपकी गणित कुंडली से AI द्वारा लिखित। व्याख्या है, निश्चितता नहीं।')}</p><Button kind="line" className="no-print mt-4" onClick={() => navigator.clipboard.writeText(open.content).then(() => toast.success(t('Copied', 'कॉपी हुआ')))}>{t('Copy text', 'कॉपी करें')}</Button></>}</Dialog>
    </div>
  )
}

function Bookings() {
  const { t, lang } = useApp()
  const q = useBookings(), people = useAstrologers(), cache = useQueryClient()
  const [ask, setAsk] = useState(null), [move, setMove] = useState(null), [slot, setSlot] = useState(null)
  const done = (m) => () => { setMove(null); toast.success(m); cache.invalidateQueries({ queryKey: ['my-bookings'] }) }, fail = (e) => toast.error(message(e))
  const services = useQuery({ queryKey: ['public', 'services'], queryFn: () => get('/services') })
  const cancel = useMutation({ mutationFn: (id) => post(`/me/bookings/${id}/cancel`), onSuccess: done(t('Booking cancelled', 'बुकिंग रद्द हुई')), onError: fail })
  const reschedule = useMutation({ mutationFn: () => post(`/me/bookings/${move.id}/reschedule`, slot), onSuccess: done(t('Booking moved', 'समय बदल गया')), onError: fail })
  const go = useNavigate(), methods = usePaymentMethods(), { pay, paying } = usePay(() => go('/payment-result'))
  const bookable = (people.data || []).filter((a) => a.bookable)
  return (
    <div><h1 className="!text-4xl">{t('My bookings', 'मेरी बुकिंग')}</h1>
      <div className="mt-6"><Load q={q} empty={<Empty title={t('No bookings yet', 'अभी कोई बुकिंग नहीं')}><Button to="/services" className="mt-4">{t('See consultations', 'परामर्श देखें')}</Button></Empty>}>{(l) => l.map((b) => { const open = ['PENDING', 'CONFIRMED', 'NEEDS_RESCHEDULE'].includes(b.bookingStatus), service = services.data?.find((s) => s.title === b.serviceName); return (
        <div key={b.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-5"><div><b className="text-lg">{b.serviceName}</b> <span className="text-haze">#{b.id}</span><p>{b.startsAt ? `${when(b.startsAt, lang)}, ${b.astrologerName}` : t('Time to be arranged', 'समय तय होना है')}</p><p className="mt-1 flex gap-2"><Status value={b.bookingStatus} /><span className="text-haze">{rupees(b.price)}, {words(b.paymentStatus)}</span></p></div>
          {open && <div className="flex gap-2">{b.bookingStatus === 'PENDING' && b.paymentStatus === 'PENDING' && methods.data?.razorpay && <Button size="sm" busy={!!paying} onClick={() => pay({ bookingId: b.id, serviceName: b.serviceName }, 'RAZORPAY')}>{t('Pay now', 'अभी भुगतान करें')}</Button>}{b.paymentStatus !== 'PENDING' && bookable.length > 0 && service && <Button size="sm" kind="line" onClick={() => { setSlot(null); setMove({ ...b, serviceId: service.id }) }}>{t('Change time', 'समय बदलें')}</Button>}<Button size="sm" kind="danger" onClick={() => setAsk({ title: t('Cancel this booking?', 'बुकिंग रद्द करें?'), text: b.paymentStatus === 'PAID' ? t('Your refund will be reviewed under our refund policy.', 'धनवापसी नीति के अनुसार विचार होगा।') : t('The time will be released.', 'समय मुक्त हो जाएगा।'), action: t('Cancel booking', 'बुकिंग रद्द करें'), run: () => cancel.mutate(b.id) })}>{t('Cancel', 'रद्द करें')}</Button></div>}</div>) })}</Load></div>
      <Confirm ask={ask} onClose={() => setAsk(null)} />
      <Dialog open={!!move} onClose={() => setMove(null)} title={t('Choose a new time', 'नया समय चुनें')}>{move && <><SlotPicker serviceId={move.serviceId} astrologers={bookable} value={slot} onChange={setSlot} /><Button className="mt-5" disabled={!slot} busy={reschedule.isPending} onClick={() => reschedule.mutate()}>{t('Move booking', 'समय बदलें')}</Button></>}</Dialog>
    </div>
  )
}

function Payments() {
  const { t, lang, site } = useApp()
  const q = useQuery({ queryKey: ['my-payments'], queryFn: () => get('/me/payments') })
  return <div><h1 className="!text-4xl">{t('My payments', 'मेरे भुगतान')}</h1><div className="mt-6"><Load q={q} empty={<Empty title={t('No payments yet', 'अभी कोई भुगतान नहीं')} />}>{(l) => l.map((p) => <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-4"><div><b>{p.serviceName}</b><p className="text-haze">{when(p.paidAt, lang)}, {words(p.provider)} {p.providerPaymentId}</p></div><div className="flex items-center gap-4"><b>{money(p.amountMinor, p.currency)}</b><Status value={p.status} /><Button size="sm" kind="line" onClick={() => import('../../kundli/pdf').then((m) => m.receiptPdf(p, site)).catch(() => toast.error(t('The receipt could not be created', 'रसीद नहीं बन सकी')))}>{t('Receipt', 'रसीद')}</Button></div></div>)}</Load></div></div>
}

export function Account() {
  const { t, signOut, user } = useApp()
  useSeo({ title: t('My account', 'मेरा खाता'), noindex: true })
  const nav = [['', t('Overview', 'सारांश')], ['kundli', t('My Kundli', 'मेरी कुंडली')], ['birth-details', t('Birth details', 'जन्म विवरण')], ['reports', t('Reports', 'रिपोर्ट')], ['bookings', t('Bookings', 'बुकिंग')], ['payments', t('Payments', 'भुगतान')], ['profile', t('Profile', 'प्रोफ़ाइल')], ['security', t('Security', 'सुरक्षा')]]
  if (!user) return <Problem error={{}} />
  return (
    <div className="wrap grid gap-10 py-12 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label={t('Account', 'खाता')} className="flex gap-1 self-start overflow-x-auto lg:sticky lg:top-24 lg:flex-col lg:p-3">{nav.map(([to, l]) => <NavLink key={to} end={!to} to={`/dashboard${to && `/${to}`}`} className={({ isActive }) => cx('shrink-0 rounded-full px-5 py-2.5 transition-colors', isActive ? 'bg-violet text-white' : 'text-haze hover:text-moon')}>{l}</NavLink>)}<NavLink to="/ai-astrology" className="shrink-0 rounded-md px-4 py-2 text-haze hover:text-moon">{t('AI conversations', 'AI बातचीत')}</NavLink><button type="button" onClick={signOut} className="shrink-0 px-4 py-2 text-left text-haze hover:text-moon">{t('Sign out', 'साइन आउट')}</button></nav>
      <div className="min-w-0"><Routes><Route index element={<Overview />} /><Route path="kundli" element={<MyKundli />} /><Route path="birth-details" element={<BirthDetails />} /><Route path="reports" element={<Reports />} /><Route path="bookings" element={<Bookings />} /><Route path="payments" element={<Payments />} /><Route path="profile" element={<Profile />} /><Route path="security" element={<Security />} /></Routes></div>
    </div>
  )
}
