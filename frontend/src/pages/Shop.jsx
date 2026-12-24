import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { get, message, post } from '../lib/api'
import { useApp, useSeo } from '../lib/app'
import { useAstrologers, useServices } from '../lib/data'
import { PLANETS } from '../lib/jyotish'
import { day, indiaDate, rupees, when, words } from '../lib/format'
import { recall, remember, usePay, usePaymentMethods } from '../lib/pay'
import { ServiceCard } from '../ui/cards'
import Jewel, { STONE, stoneOf } from '../ui/Jewel'
import { Area, Button, Empty, Input, Load, Loading, PageHead, Problem, Status, Tabs, cx } from '../ui/kit'
import { Lift, Magnet, Rise, Tilt } from '../ui/motion'
import Slider from '../ui/Slider'
import { Prose } from './Ai'


function Price({ s }) {
  return <span className="whitespace-nowrap">{s.discountPercent > 0 && <s className="mr-2 text-haze">{rupees(s.listPrice)}</s>}<span className="font-display text-3xl">{rupees(s.price)}</span>{s.priceUsd != null && <span className="ml-2 text-haze">${s.priceUsd}</span>}</span>
}

const picture = (u) => /^(\/api\/|https:)/.test(u || '')

export function Services() {
  const { t } = useApp()
  const q = useServices(), [only, setOnly] = useState('')
  useSeo({ title: t('Consultations', 'परामर्श'), jsonLd: q.data && { '@context': 'https://schema.org', '@graph': q.data.map((s) => ({ '@type': 'Service', name: s.title, description: s.description, offers: { '@type': 'Offer', price: s.price, priceCurrency: 'INR' } })) } })
  return (
    <>
      <PageHead art="navaratna" title={t('Consultations with a person, not a template', 'सीधे ज्योतिषी से परामर्श')}>{t('Choose the subject closest to your question. You will share your birth details while booking.', 'अपने प्रश्न के सबसे निकट विषय चुनें। जन्म विवरण बुकिंग में भरें।')}</PageHead>
      <div className="wrap py-16"><Load q={q} empty={<Empty title={t('No consultations are open right now', 'अभी कोई परामर्श उपलब्ध नहीं है')} />}>{(all) => { const kinds = [...new Set(all.map((s) => s.category))]; return <>
        {kinds.length > 1 && <Tabs label={t('Subject', 'विषय')} value={only} onChange={setOnly} options={[['', t('All', 'सभी')], ...kinds.map((k) => [k, k])]} />}
        <div className="mt-10 grid gap-7 md:grid-cols-2 xl:grid-cols-3">{all.filter((s) => !only || s.category === only).map((s, i) => <Lift key={s.id} i={i % 3}><ServiceCard as="h2" s={s} /></Lift>)}</div>
      </> }}</Load></div>
    </>
  )
}

export function ServicePage() {
  const { slug } = useParams()
  const { t, site } = useApp()
  const q = useServices(), s = q.data?.find((x) => x.slug === slug)
  useSeo({ title: s?.title, description: s?.description, image: s?.imageUrl, noindex: q.isSuccess && !s, jsonLd: s && { '@context': 'https://schema.org', '@type': 'Service', name: s.title, description: s.description, provider: { '@type': 'Organization', name: site.brand }, offers: { '@type': 'Offer', price: s.price, priceCurrency: 'INR' } } })
  if (q.isPending) return <Loading />
  if (q.isError) return <div className="wrap py-16"><Problem error={q.error} retry={q.refetch} /></div>
  if (!s) return <Empty title={t('This consultation is not available', 'यह परामर्श उपलब्ध नहीं है')}><Button to="/services" className="mt-4">{t('See consultations', 'परामर्श देखें')}</Button></Empty>
  const stone = stoneOf(s), live = s.deliveryType !== 'REPORT', others = q.data.filter((x) => x.id !== s.id)
  const steps = [[t('Book and pay', 'बुक करें और भुगतान करें'), t('Fill in your birth details and your question. Payment happens in the provider’s own window.', 'जन्म विवरण और प्रश्न भरें। भुगतान प्रदाता की सुरक्षित विंडो में होता है।')], [t('Your chart is prepared', 'कुंडली तैयार होती है'), t('The astrologer reads it before you speak, with your question in mind.', 'बातचीत से पहले ज्योतिषी आपके प्रश्न के साथ कुंडली पढ़ते हैं।')], live ? [t(`${s.duration} minutes together`, `${s.duration} मिनट की बातचीत`), t('Ask anything about the subject. Bring a notebook.', 'विषय पर कुछ भी पूछें। कॉपी साथ रखें।')] : [t('A written report', 'लिखित रिपोर्ट'), t('You receive the reading in writing and can return to it.', 'पठन लिखित रूप में मिलता है, जब चाहें देखें।')]]
  return (
    <>
      <div className="relative -mt-18 overflow-hidden border-b border-line sky-page" style={{ '--glow': stone.glow }}><div className="wrap grid items-center gap-12 pt-34 pb-16 lg:grid-cols-[1.3fr_1fr] lg:pb-24">
        <div><Link to="/services" className="link">{t('All consultations', 'सभी परामर्श')}</Link><Rise as="h1" text={s.title} className="mt-5" /><p className="mt-6 max-w-xl text-xl text-moon/85">{s.description}</p>
          <div className="mt-9 flex flex-wrap items-center gap-6"><Magnet><Button to={`/booking/${s.id}`} className="!min-h-13 !px-8">{t('Book now', 'अभी बुक करें')}</Button></Magnet><p><Price s={s} /><span className="block text-haze">{live ? `${s.duration} ${t('minutes, live', 'मिनट, लाइव')}` : t('Written report', 'लिखित रिपोर्ट')}</span></p></div></div>
        {picture(s.imageUrl) ? <Tilt className="mx-auto w-full max-w-md rounded-[2rem]"><img src={s.imageUrl} alt="" className="aspect-square w-full rounded-[2rem] object-cover" /></Tilt> : <figure className="mx-auto w-full max-w-lg text-center"><Jewel name={stone.art} eager sizes="(min-width: 64rem) 500px, 88vw" className="drift w-full" /><figcaption className="mt-2 text-haze">{stone.graha ? t(`${STONE[stone.graha][2]}, the stone of ${PLANETS[stone.graha].en}`, `${STONE[stone.graha][3]}, ${PLANETS[stone.graha].hi} का रत्न`) : t('Navaratna, the nine stones of the nine grahas', 'नवरत्न, नौ ग्रहों के नौ रत्न')}</figcaption></figure>}
      </div></div>
      <div className="wrap grid gap-16 py-20 lg:grid-cols-[1.3fr_1fr]">
        <div>{s.details && <div className="mb-14"><h2 className="!text-3xl">{t('What this covers', 'इसमें क्या शामिल है')}</h2><div className="mt-5 max-w-2xl text-lg"><Prose text={s.details} /></div></div>}
          <h2 className="!text-3xl">{t('How the session goes', 'परामर्श कैसे होता है')}</h2><ol className="mt-8 space-y-8">{steps.map(([a, b], i) => <Lift as="li" i={i} key={a} className="flex gap-6"><span className="grid size-12 shrink-0 place-items-center rounded-full border border-gold/60 font-display text-xl text-gold">{i + 1}</span><div><h3>{a}</h3><p className="mt-1 text-haze">{b}</p></div></Lift>)}</ol></div>
        <aside className="space-y-6 self-start lg:sticky lg:top-28">{site.bookingPolicy && <div className="panel p-7"><h2 className="!text-2xl">{t('Before you book', 'बुकिंग से पहले')}</h2><p className="mt-3 whitespace-pre-line text-haze">{site.bookingPolicy}</p></div>}{site.refundPolicy && <div className="panel p-7"><h2 className="!text-2xl">{t('Refunds', 'धनवापसी')}</h2><p className="mt-3 whitespace-pre-line text-haze">{site.refundPolicy}</p></div>}<div className="panel p-7"><h2 className="!text-2xl">{t('Not sure this is the one?', 'तय नहीं कर पा रहे?')}</h2><p className="mt-3 text-haze">{t('Tell us your question and we will point you to the right session.', 'अपना प्रश्न बताएँ, हम सही परामर्श सुझाएँगे।')}</p><Button kind="line" to="/contact" className="mt-5">{t('Write to us', 'हमें लिखें')}</Button></div></aside>
      </div>
      {others.length > 0 && <section className="overflow-hidden border-t border-line py-20"><div className="wrap"><h2 className="!text-3xl">{t('Other consultations', 'अन्य परामर्श')}</h2><Slider className="mt-8" label={t('Other consultations', 'अन्य परामर्श')} items={others} render={(x) => <ServiceCard s={x} />} /></div></section>}
    </>
  )
}

export function Pricing() {
  const { t, site } = useApp()
  const q = useServices()
  useSeo({ title: t('Pricing', 'शुल्क') })
  return (
    <>
      <PageHead art="jupiter" glow={STONE.Jupiter[1]} title={t('What things cost', 'शुल्क')}>{t('Kundli, dasha and compatibility calculations are free. You pay only for time with an astrologer.', 'कुंडली, दशा और गुण मिलान निःशुल्क हैं। शुल्क केवल ज्योतिषी के समय का है।')}</PageHead>
      <div className="wrap max-w-5xl py-16">
        <Load q={q}>{(all) => <table className="w-full text-left text-lg"><thead className="border-b border-gold/50 text-base text-haze"><tr><th className="py-3 font-medium">{t('Consultation', 'परामर्श')}</th><th className="font-medium">{t('Length', 'अवधि')}</th><th className="text-right font-medium">{t('Price', 'शुल्क')}</th></tr></thead><tbody>{all.map((s) => <tr key={s.id} className="border-b border-line transition-colors hover:bg-violet/10"><td className="py-5 pr-3"><Link className="link" to={`/services/${s.slug}`}>{s.title}</Link></td><td>{s.deliveryType === 'REPORT' ? t('Written', 'लिखित') : `${s.duration} ${t('min', 'मिनट')}`}</td><td className="text-right"><Price s={s} /></td></tr>)}</tbody></table>}</Load>
        {site.refundPolicy && <div className="mt-12"><h2 className="text-2xl">{t('Refunds', 'धनवापसी')}</h2><p className="mt-3 whitespace-pre-line text-haze">{site.refundPolicy}</p></div>}
      </div>
    </>
  )
}


export function Astrologers() {
  const { t } = useApp()
  const q = useAstrologers()
  useSeo({ title: t('Our astrologers', 'हमारे ज्योतिषी') })
  return (
    <>
      <PageHead art="nakshatra" title={t('Our astrologers', 'हमारे ज्योतिषी')} />
      <div className="wrap py-12"><Load q={q} empty={<Empty title={t('Profiles are being prepared', 'परिचय तैयार हो रहे हैं')}>{t('You can still book a consultation and we will arrange the time with you.', 'आप परामर्श बुक कर सकते हैं, समय हम आपसे तय करेंगे।')}<Button to="/services" className="mt-5">{t('See consultations', 'परामर्श देखें')}</Button></Empty>}>{(l) => l.map((a) => (
        <Lift as="article" key={a.id} className="grid items-center gap-8 border-b border-line py-12 md:grid-cols-[16rem_1fr] md:gap-14">
          {a.photoUrl ? <img src={a.photoUrl} alt={a.name} className="aspect-[4/5] w-full max-w-64 rounded-[1.6rem] border border-gold/40 object-cover" /> : <span className="grid aspect-[4/5] w-full max-w-64 place-items-center rounded-[1.6rem] border border-gold/40 bg-dusk font-display text-8xl text-gold" aria-hidden>{a.name[0]}</span>}
          <div><h2>{a.name}</h2><p className="text-haze">{[a.experienceYears && t(`${a.experienceYears} years of practice`, `${a.experienceYears} वर्ष का अनुभव`), a.languages, a.specialities].filter(Boolean).join('. ')}</p><p className="mt-3 max-w-2xl whitespace-pre-line">{a.bio}</p><Button to="/services" kind="line" className="mt-4">{t('Book a consultation', 'परामर्श बुक करें')}</Button></div>
        </Lift>))}</Load></div>
    </>
  )
}

export function SlotPicker({ serviceId, astrologers, value, onChange }) {
  const { t, lang } = useApp()
  const [who, setWho] = useState(String(astrologers[0].id)), [date, setDate] = useState(indiaDate(1))
  const q = useQuery({ queryKey: ['slots', serviceId, who, date], queryFn: () => get('/public/slots', { serviceId, astrologerId: who, date }), staleTime: 0 })
  const change = (fn) => (v) => { fn(v); onChange(null) }
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label><span className="mb-1 block font-medium">{t('Astrologer', 'ज्योतिषी')}</span><select className="field" value={who} onChange={(e) => change(setWho)(e.target.value)}>{astrologers.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <Input label={t('Date', 'तिथि')} type="date" min={indiaDate()} max={indiaDate(89)} value={date} onChange={(e) => e.target.value && change(setDate)(e.target.value)} />
      </div>
      <div className="mt-4 min-h-16">
        {q.isPending ? <p className="text-haze">{t('Checking times…', 'समय देखा जा रहा है…')}</p> : q.isError ? <Problem error={q.error} retry={q.refetch} /> : q.data.length === 0 ? <p className="text-haze">{t('No free times on this day. Try another date.', 'इस दिन समय खाली नहीं है। दूसरी तिथि चुनें।')}</p>
          : <div className="flex flex-wrap gap-2" role="group" aria-label={t('Free times', 'खाली समय')}>{q.data.map((s) => <button key={s} type="button" aria-pressed={value?.startsAt === s} onClick={() => onChange({ startsAt: s, astrologerId: Number(who) })} className={cx('min-h-11 rounded-full border px-5 transition-colors', value?.startsAt === s ? 'border-violet bg-violet text-white' : 'border-line hover:border-iris')}>{new Date(s).toLocaleTimeString(lang === 'hi' ? 'hi-IN' : 'en-IN', { hour: 'numeric', minute: '2-digit' })}</button>)}</div>}
        <p className="mt-2 text-[.95rem] text-haze">{t('Times are shown in your timezone', 'समय आपके क्षेत्र के अनुसार')}: {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
      </div>
    </div>
  )
}

const schema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(120), email: z.email('Enter a valid email'), phone: z.string().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number'),
  dateOfBirth: z.string().min(1, 'Enter the birth date'), birthTime: z.string().min(1, 'Enter the birth time'), birthPlace: z.string().trim().min(2, 'Enter the birthplace').max(190), question: z.string().trim().min(5, 'Tell us what you would like to discuss').max(4000),
})

function Progress({ at }) {
  const { t } = useApp()
  return <ol className="flex flex-wrap gap-x-6 gap-y-2">{[t('Your details', 'आपका विवरण'), t('Payment', 'भुगतान'), t('Confirmed', 'पुष्टि')].map((x, i) => <li key={x} aria-current={i === at ? 'step' : undefined} className={cx('flex items-center gap-2', i > at && 'text-haze')}><span className={cx('grid size-7 place-items-center rounded-full border text-[.9rem]', i < at ? 'border-leaf text-leaf' : i === at ? 'border-violet bg-violet text-white' : 'border-line')}>{i + 1}</span>{x}</li>)}</ol>
}

export function Booking() {
  const { id } = useParams()
  const { t, user, site } = useApp()
  const go = useNavigate()
  const services = useServices(), people = useAstrologers(), methods = usePaymentMethods(), { pay, paying } = usePay(() => go('/payment-result'))
  const s = services.data?.find((x) => x.id === Number(id))
  const [slot, setSlot] = useState(null), [code, setCode] = useState(''), [coupon, setCoupon] = useState(null), [made, setMade] = useState(null)
  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm({ resolver: zodResolver(schema) })
  useEffect(() => { if (user && !isDirty) reset({ fullName: user.role === 'CUSTOMER' ? user.fullName : '', email: user.role === 'CUSTOMER' ? user.email : '', phone: user.phone || '' }) }, [user, reset, isDirty])
  useSeo({ title: s?.title })
  const apply = useMutation({ mutationFn: () => get('/public/coupon', { code, serviceId: id }), onSuccess: (r) => setCoupon({ ...r, code }), onError: (e) => { setCoupon(null); toast.error(message(e)) } })
  const create = useMutation({
    mutationFn: (v) => post('/bookings', { ...v, serviceId: Number(id), couponCode: coupon?.code, ...slot }),
    onSuccess: (r) => { remember(r); if (r.paymentRequired) { setMade(r); window.scrollTo(0, 0) } else go('/payment-result') },
    onError: (e) => toast.error(message(e)),
  })

  if (services.isPending || people.isPending) return <Loading />
  if (services.isError) return <div className="wrap py-16"><Problem error={services.error} retry={services.refetch} /></div>
  if (!s) return <Empty title={t('This consultation is not available', 'यह परामर्श उपलब्ध नहीं है')}><Button to="/services" className="mt-4">{t('See consultations', 'परामर्श देखें')}</Button></Empty>
  const bookable = (people.data || []).filter((a) => a.bookable), needSlot = s.deliveryType === 'LIVE' && bookable.length > 0
  const e = (k) => errors[k]?.message

  if (made) return (
    <div className="wrap max-w-2xl py-16"><div className="glass p-7 md:p-11"><Progress at={1} />
      <h1 className="mt-8 !text-4xl">{t('Complete your payment', 'भुगतान पूरा करें')}</h1>
      <dl className="mt-8 grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 border-y border-line py-6"><dt className="text-haze">{t('Booking', 'बुकिंग')}</dt><dd>#{made.bookingId}</dd><dt className="text-haze">{t('Consultation', 'परामर्श')}</dt><dd>{made.serviceName}</dd>{slot && <><dt className="text-haze">{t('Time', 'समय')}</dt><dd>{when(slot.startsAt)}</dd></>}<dt className="text-haze">{t('Amount', 'राशि')}</dt><dd className="text-xl font-semibold">{rupees(made.servicePrice)}{made.priceUsd != null && ` / $${made.priceUsd}`}</dd></dl>
      {slot && <p className="mt-4 text-gold">{t('This time is held for you until', 'यह समय आपके लिए सुरक्षित है')} {new Date(made.holdUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        {methods.data?.razorpay && <Button busy={paying === 'RAZORPAY'} disabled={!!paying} onClick={() => pay(made, 'RAZORPAY')}>{t('Pay in rupees (UPI, card, netbanking)', 'रुपये में भुगतान (UPI, कार्ड)')}</Button>}
        {methods.data?.stripe && made.priceUsd != null && <Button kind="line" busy={paying === 'STRIPE'} disabled={!!paying} onClick={() => pay(made, 'STRIPE')}>{t('Pay in US dollars (international card)', 'डॉलर में भुगतान')}</Button>}
      </div>
      {methods.data && !methods.data.razorpay && !(methods.data.stripe && made.priceUsd != null) && <p className="mt-4">{t('Online payment is not switched on yet. Your request is saved and we will contact you.', 'ऑनलाइन भुगतान अभी चालू नहीं है। आपका अनुरोध सुरक्षित है, हम संपर्क करेंगे।')}</p>}
    </div></div>
  )
  return (
    <div className="wrap grid gap-12 py-14 lg:grid-cols-[1fr_23rem]">
      <form noValidate className="max-w-3xl space-y-7" onSubmit={handleSubmit((v) => { if (needSlot && !slot) { toast.error(t('Choose a time first', 'पहले समय चुनें')); return } create.mutate(v) })}>
        <div><Progress at={0} /><h1 className="mt-7 !text-[clamp(2.2rem,4.5vw,3.5rem)]">{s.title}</h1></div>
        {needSlot && <fieldset className="panel p-6 md:p-8"><legend className="float-left mb-5 w-full font-display text-2xl">{t('When', 'कब')}</legend><SlotPicker serviceId={s.id} astrologers={bookable} value={slot} onChange={setSlot} /></fieldset>}
        <fieldset className="panel grid gap-5 p-6 sm:grid-cols-2 md:p-8"><legend className="float-left font-display text-2xl sm:col-span-2">{t('About you', 'आपका विवरण')}</legend>
          <Input label={t('Full name', 'पूरा नाम')} autoComplete="name" error={e('fullName')} {...register('fullName')} /><Input label={t('Phone, with country code', 'फ़ोन (देश कोड सहित)')} type="tel" autoComplete="tel" error={e('phone')} {...register('phone')} />
          <Input className="sm:col-span-2" label={t('Email', 'ईमेल')} type="email" autoComplete="email" error={e('email')} {...register('email')} />
        </fieldset>
        <fieldset className="panel grid gap-5 p-6 sm:grid-cols-2 md:p-8"><legend className="float-left font-display text-2xl sm:col-span-2">{t('Birth details', 'जन्म विवरण')}</legend>
          <Input label={t('Birth date', 'जन्म तिथि')} type="date" max={new Date().toISOString().slice(0, 10)} error={e('dateOfBirth')} {...register('dateOfBirth')} /><Input label={t('Birth time', 'जन्म समय')} type="time" error={e('birthTime')} {...register('birthTime')} />
          <Input className="sm:col-span-2" label={t('Birthplace', 'जन्म स्थान')} error={e('birthPlace')} {...register('birthPlace')} />
          <Area className="sm:col-span-2" label={t('What would you like to discuss?', 'आप किस विषय पर बात करना चाहते हैं?')} error={e('question')} {...register('question')} />
        </fieldset>
        <Button type="submit" busy={create.isPending} className="w-full sm:w-auto">{t('Continue to payment', 'भुगतान पर जाएँ')}</Button>
        {!user && <p className="text-haze">{t('You can book without an account. Sign in first if you want this booking in your dashboard.', 'बिना खाते के भी बुक कर सकते हैं। डैशबोर्ड में देखने के लिए पहले साइन इन करें।')}</p>}
      </form>
      <aside className="glass self-start p-7 lg:sticky lg:top-24">
        <Jewel name={stoneOf(s).art} eager sizes="200px" className="mx-auto -mt-2 mb-2 w-48" /><p className="text-haze">{s.description}</p>
        <div className="mt-6 flex gap-2"><input aria-label={t('Coupon code', 'कूपन कोड')} className="field uppercase" placeholder={t('Coupon', 'कूपन')} value={code} onChange={(x) => { setCode(x.target.value); setCoupon(null) }} /><Button kind="line" disabled={!code.trim()} busy={apply.isPending} onClick={() => apply.mutate()}>{t('Apply', 'लगाएँ')}</Button></div>
        <dl className="mt-5 space-y-1 border-t border-line pt-4">{[[t('Price', 'शुल्क'), rupees(s.price)], coupon && [t('Coupon', 'कूपन'), `−${rupees(coupon.discount)}`], [t('To pay', 'कुल'), rupees(coupon ? coupon.price : s.price)]].filter(Boolean).map(([a, b]) => <div key={a} className="flex justify-between last:mt-2 last:font-display last:text-2xl"><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
        {site.bookingPolicy && <p className="mt-4 text-[.95rem] whitespace-pre-line text-haze">{site.bookingPolicy}</p>}
      </aside>
    </div>
  )
}

export function PaymentResult() {
  const { t, lang, user } = useApp()
  const [params] = useSearchParams()
  const [b] = useState(recall)
  const q = useQuery({ queryKey: ['payment-status', b?.bookingId], enabled: !!b, queryFn: () => post('/payment/status', { bookingId: b.bookingId, bookingToken: b.bookingToken }), refetchInterval: (x) => (x.state.data?.paymentStatus === 'PENDING' && x.state.dataUpdateCount < 12 && !params.get('cancelled') ? 4000 : false), staleTime: 0 })
  const methods = usePaymentMethods(), { pay, paying } = usePay(() => q.refetch())
  useSeo({ title: t('Booking status', 'बुकिंग स्थिति'), noindex: true })
  if (!b) return <Empty title={t('Your booking is safe', 'आपकी बुकिंग सुरक्षित है')}>{t('This page no longer has its reference. Check your dashboard, or write to us with your email address.', 'इस पेज का संदर्भ उपलब्ध नहीं है। डैशबोर्ड देखें या हमें लिखें।')}</Empty>
  return <div className="wrap max-w-2xl py-16"><div className="glass p-7 md:p-11"><Load q={q}>{(s) => {
    const ok = ['PAID', 'NOT_REQUIRED'].includes(s.paymentStatus)
    return <>
      <Progress at={ok ? 3 : 1} />
      <h1 className="mt-8 !text-4xl">{ok ? t('Your consultation is booked', 'आपका परामर्श बुक हो गया') : params.get('cancelled') ? t('Payment was not completed', 'भुगतान पूरा नहीं हुआ') : t('Waiting for your payment to be confirmed', 'भुगतान की पुष्टि की प्रतीक्षा')}</h1>
      <p className="mt-4 text-lg text-haze">{s.bookingStatus === 'NEEDS_RESCHEDULE' ? t('Your payment arrived after the held time ran out, so we will contact you to agree a new one.', 'भुगतान देर से मिला, इसलिए नया समय तय करने के लिए हम संपर्क करेंगे।') : ok ? t('Keep the booking number for any question.', 'किसी भी प्रश्न के लिए बुकिंग संख्या रखें।') : s.bookingStatus === 'EXPIRED' ? t('The time to pay ran out. Please book again. If money left your account it will be matched automatically.', 'भुगतान का समय समाप्त हो गया। कृपया दोबारा बुक करें। यदि राशि कट गई है तो अपने आप मिलान होगा।') : t('If money left your account it is matched automatically, and we check for it before asking you to pay again.', 'यदि राशि कट गई है तो अपने आप मिलान होगा। दोबारा भुगतान से पहले हम इसकी जाँच करते हैं।')}</p>
      <dl className="mt-8 grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 border-y border-line py-6"><dt className="text-haze">{t('Booking', 'बुकिंग')}</dt><dd>#{s.id}</dd><dt className="text-haze">{t('Consultation', 'परामर्श')}</dt><dd>{s.serviceName}</dd>{s.startsAt && <><dt className="text-haze">{t('Time', 'समय')}</dt><dd>{when(s.startsAt, lang)}</dd></>}<dt className="text-haze">{t('Amount', 'राशि')}</dt><dd>{rupees(s.price)}</dd><dt className="text-haze">{t('Status', 'स्थिति')}</dt><dd><Status value={s.bookingStatus}>{words(s.bookingStatus)}</Status></dd></dl>
      <div className="mt-6 flex gap-3">{!ok && s.bookingStatus === 'PENDING' && methods.data?.razorpay && <Button busy={!!paying} onClick={() => pay({ ...b, serviceName: s.serviceName }, 'RAZORPAY')}>{t('Pay now', 'अभी भुगतान करें')}</Button>}{!ok && <Button kind="line" busy={q.isFetching} onClick={() => q.refetch()}>{t('Check again', 'फिर जाँचें')}</Button>}<Button kind="line" to={user ? '/dashboard/bookings' : '/'}>{user ? t('My bookings', 'मेरी बुकिंग') : t('Home', 'मुखपृष्ठ')}</Button></div>
    </>
  }}</Load></div><p className="sr-only">{day(new Date())}</p></div>
}
