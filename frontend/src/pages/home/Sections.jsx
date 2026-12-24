import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { get } from '../../lib/api'
import { ownerHere, useApp } from '../../lib/app'
import { useAstrologers, useServices } from '../../lib/data'
import { HI } from '../../lib/home'
import { NAKSHATRAS, SIGNS, name } from '../../lib/jyotish'
import { ArticleCard, ServiceCard } from '../../ui/cards'
import FaqList from '../../ui/FaqList'
import Jewel from '../../ui/Jewel'
import MoonFace from '../../ui/MoonFace'
import { Button, Dial, cx } from '../../ui/kit'
import { Counter, Lift, Magnet, Rise, Tilt } from '../../ui/motion'
import Slider from '../../ui/Slider'
import Explore from './Explore'
import Explorer from './Explorer'
import Journey from './Journey'
import Mind from './Mind'

/** Seen only in the owner's own browser, in place of a section that has nothing real to show yet. */
function OwnerNote({ title, to, children }) {
  if (!ownerHere()) return null
  return <section className="wrap py-10"><div className="panel flex flex-wrap items-center justify-between gap-4 border-dashed border-gold/60 p-6"><p><b>{title}</b> <span className="text-haze">{children} Only you see this note.</span></p><a className="btn btn-line btn-sm" href={to}>Open the dashboard</a></div></section>
}
const Head = ({ title, text, link }) => <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4"><div><Rise text={title} className="max-w-3xl" />{text && <p className="mt-4 max-w-xl text-lg text-haze">{text}</p>}</div>{link && <Link to={link[0]} className="link">{link[1]}</Link>}</div>

function Today() {
  const { t, lang } = useApp()
  const [sky, setSky] = useState(null)
  useEffect(() => {
    let on = true
    const load = () => import('../../sky/positions').then((m) => {
      if (!on) return
      const now = new Date()
      setSky({ now, p: m.panchang(now) })
    })
    load()
    const timer = setInterval(load, 60_000)
    return () => { on = false; clearInterval(timer) }
  }, [])
  const p = sky?.p
  const pair = (x) => t(x[0], x[1])
  return (
    <section className="relative overflow-hidden py-16 md:py-24">
      <div className="wrap grid min-h-[34rem] items-center gap-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-20">
        {sky && <>
          <div className="relative mx-auto w-full max-w-[36rem] lg:-ml-24 lg:w-[calc(100%+6rem)] lg:max-w-none"><Dial className="absolute -inset-[4%] text-gold/45" /><MoonFace className="relative w-full p-[9%]" apart={p.apart} label={t(`The Moon now, ${pair(p.tithi)}`, `आज का चंद्र, ${pair(p.tithi)}`)} /></div>
          <div>
            <h2>{t('Today’s panchang', 'आज का पंचांग')}</h2>
            <p className="mt-2 text-haze">{sky.now.toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })} IST</p>
            <dl className="mt-7">{[[t('Tithi', 'तिथि'), `${p.waxing ? t('Shukla', 'शुक्ल') : t('Krishna', 'कृष्ण')} ${pair(p.tithi)}`], [t('Nakshatra', 'नक्षत्र'), `${name(NAKSHATRAS[p.nakshatra], lang)}, ${t('pada', 'चरण')} ${p.pada}`], [t('Yoga', 'योग'), pair(p.yoga)], [t('Moon in', 'चंद्र राशि'), name(SIGNS[p.moonSign], lang)], [t('Sun in', 'सूर्य राशि'), name(SIGNS[p.sunSign], lang)]].map(([a, b]) => <div key={a} className="flex items-baseline justify-between gap-6 border-b border-line py-3"><dt className="text-haze">{a}</dt><dd className="font-display text-2xl">{b}</dd></div>)}</dl>
            <p className="mt-7"><Link className="link" to="/kundli">{t('See where the Moon stood when you were born', 'अपने जन्म के समय का चंद्र देखें')}</Link></p>
          </div>
        </>}
      </div>
    </section>
  )
}


function Services({ title, text }) {
  const { t } = useApp()
  const list = (useServices().data || []).filter((s) => s.featured)
  if (!list.length) return null
  return <section className="overflow-hidden py-24 md:py-32"><div className="wrap"><Head title={title} text={text} link={['/services', t('See every consultation', 'सभी परामर्श देखें')]} /><Slider className="mt-12" label={title} items={list} render={(s) => <ServiceCard s={s} />} /></div></section>
}

function Banners() {
  const { homepage } = useApp()
  const list = (homepage.banners || []).filter((b) => b.enabled && b.title)
  if (!list.length) return null
  return <section className="overflow-hidden py-16"><div className="wrap"><Slider label="Highlights" items={list} keyOf={(b) => b.title + b.link} width="min(68rem, 88vw)" render={(b) => (
    <article className="relative flex min-h-[24rem] flex-col justify-end overflow-hidden rounded-[1.8rem] border border-line bg-dusk p-8 md:p-12">
      {b.imageUrl && <img src={b.imageUrl} alt="" draggable="false" loading="lazy" className="absolute inset-0 size-full object-cover" />}<div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
      <div className="relative max-w-2xl text-[#f5f3ef]"><h2 className="!text-[clamp(1.9rem,4vw,3.2rem)]">{b.title}</h2>{b.text && <p className="mt-3 text-lg">{b.text}</p>}{b.link && <a href={b.link} className="btn btn-gold mt-6">{b.button || 'Open'}</a>}</div>
    </article>)} /></div></section>
}

function Astrologer({ title }) {
  const { t } = useApp()
  const q = useAstrologers(), a = q.data?.[0]
  if (!a) return q.data ? <OwnerNote title="Meet your astrologer is waiting for a profile." to="/admin/astrologers">Add a name, photo, languages and years of practice.</OwnerNote> : null
  const facts = [a.experienceYears && [<Counter key="n" value={String(a.experienceYears)} />, t('years of practice', 'वर्ष का अनुभव')], a.languages && [a.languages, t('spoken', 'भाषाएँ')]].filter(Boolean)
  return (
    <section className="py-24 md:py-32"><div className="wrap grid items-center gap-14 lg:grid-cols-[minmax(0,26rem)_1fr] lg:gap-24">
      <Lift><Tilt max={7} className="mx-auto max-w-sm rounded-[2rem]"><div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] border border-gold/50 bg-dusk shadow-(--lift)">
        {a.photoUrl ? <img src={a.photoUrl} alt={a.name} loading="lazy" className="size-full object-cover" /> : <span className="case grid size-full place-items-center" aria-hidden><Jewel name="navaratna" sizes="380px" className="w-[94%]" /></span>}
        <svg viewBox="0 0 400 500" className="absolute inset-3 text-gold/60" fill="none" stroke="currentColor" preserveAspectRatio="none" aria-hidden><path d="M0 40V0H40M360 0H400V40M400 460V500H360M40 500H0V460" strokeWidth="2" /></svg>
      </div></Tilt></Lift>
      <div><p className="text-lg text-haze">{title}</p><Rise text={a.name} className="mt-2 !text-[clamp(2.6rem,6vw,5rem)]" />
        <dl className="mt-7 flex flex-wrap gap-x-12 gap-y-4">{facts.map(([v, l]) => <div key={l} className="flex flex-col-reverse"><dt className="text-haze">{l}</dt><dd className="font-display text-3xl text-gold">{v}</dd></div>)}</dl>
        {a.bio && <p className="mt-7 max-w-2xl text-lg whitespace-pre-line text-moon/90">{a.bio}</p>}
        {a.specialities && <ul className="mt-7 flex flex-wrap gap-2.5">{a.specialities.split(',').map((x) => x.trim()).filter(Boolean).map((x) => <li key={x} className="rounded-full border border-line px-4 py-1.5">{x}</li>)}</ul>}
        <div className="mt-9 flex flex-wrap gap-3"><Magnet><Button to="/services">{t('Book a consultation', 'परामर्श बुक करें')}</Button></Magnet>{q.data.length > 1 && <Button kind="line" to="/astrologers">{t('All astrologers', 'सभी ज्योतिषी')}</Button>}</div></div>
    </div></section>
  )
}

function Voices({ title, text }) {
  const { homepage, t } = useApp()
  const list = (homepage.testimonials || []).filter((v) => v.text)
  if (!list.length) return <OwnerNote title="Testimonials are empty." to="/admin/website">Add words your clients have really given you.</OwnerNote>
  return <section className="overflow-hidden py-24 md:py-32"><div className="wrap"><Head title={title} text={text} /><Slider className="mt-12" depth label={title} items={list} keyOf={(v) => v.name + v.text} width="min(34rem, 84vw)" render={(v) => (
    <blockquote className="glass flex h-full flex-col !rounded-[1.8rem] p-8 md:p-10">
      {Number(v.rating) > 0 && <p className="mb-5 flex gap-1 text-gold" role="img" aria-label={t(`${v.rating} out of 5 stars`, `5 में से ${v.rating} तारे`)}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={cx('size-5', n > Number(v.rating) && 'opacity-25')} fill="currentColor" strokeWidth={0} aria-hidden />)}</p>}
      <p className="flex-1 font-display text-2xl leading-snug">{v.text}</p>
      <footer className="mt-8 flex items-center gap-4">{v.photoUrl && <img src={v.photoUrl} alt="" className="size-12 rounded-full object-cover" />}<span><b>{v.name}</b>{v.role && <span className="block text-haze">{v.role}</span>}</span></footer>
    </blockquote>)} /></div></section>
}

function Latest({ title, text }) {
  const { t } = useApp()
  const list = useQuery({ queryKey: ['public', 'articles', 'home'], queryFn: () => get('/public/articles', { size: 8 }) }).data?.page.items
  if (!list?.length) return null
  return <section className="overflow-hidden py-24 md:py-32"><div className="wrap"><Head title={title} text={text} link={['/articles', t('Every article', 'सभी लेख')]} /><Slider className="mt-12" label={title} items={list} gap={32} width="min(24rem, 80vw)" render={(a) => <ArticleCard a={a} />} /></div></section>
}

function Stars() {
  const { t, lang } = useApp()
  return (
    <section className="py-24"><div className="wrap">
      <h2>{t('Twenty-seven stars on the Moon’s road', 'चंद्र पथ के सत्ताईस नक्षत्र')}</h2>
      <p className="mt-3 max-w-2xl text-haze">{t('The Moon rests in one nakshatra each day. The one it held when you were born sets your dasha sequence.', 'चंद्रमा प्रतिदिन एक नक्षत्र में रहता है। जन्म का नक्षत्र ही आपकी दशा का क्रम तय करता है।')}</p>
      <ul className="mt-8 columns-2 gap-8 sm:columns-3 lg:columns-4">{NAKSHATRAS.map((n, i) => <li key={n.en} className="break-inside-avoid border-b border-line py-2"><Link to={`/nakshatras#${i + 1}`} className="hover:text-gold">{name(n, lang)}</Link></li>)}</ul>
    </div></section>
  )
}

function Numbers() {
  const { homepage } = useApp()
  if (!homepage.stats?.length) return null
  return <section className="py-20"><dl className="wrap grid grid-cols-2 gap-x-8 gap-y-10 border-y border-line py-14 md:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">{homepage.stats.map((s) => <div key={s.label} className="flex flex-col-reverse"><dt className="mt-1 text-haze">{s.label}</dt><dd className="font-display text-5xl text-gold"><Counter value={s.value} /></dd></div>)}</dl></section>
}

function Questions() {
  const { homepage, t } = useApp()
  if (!homepage.faq?.length) return null
  return <section className="py-24"><div className="wrap grid gap-10 lg:grid-cols-[1fr_1.7fr]"><Rise text={t('Questions people ask', 'आम प्रश्न')} /><FaqList items={homepage.faq} /></div></section>
}

function Ending({ title, text, button, to }) {
  return (
    <section className="relative -mb-px grid min-h-[92svh] place-items-center overflow-hidden limb">
      <div className="wrap relative z-10 pb-[26svh] text-center"><Rise text={title} className="mx-auto max-w-4xl !text-[clamp(2.5rem,6.4vw,5.6rem)]" />{text && <p className="mx-auto mt-6 max-w-xl text-xl text-haze">{text}</p>}<Lift i={6} className="mt-10"><Magnet><Button kind="gold" to={to || '/kundli'} className="!min-h-14 !px-9 !text-lg">{button}</Button></Magnet></Lift></div>
    </section>
  )
}

const SECTIONS = { banners: Banners, explore: Explore, ai: Mind, services: Services, today: Today, journey: Journey, astrologer: Astrologer, stats: Numbers, testimonials: Voices, articles: Latest, faq: Questions, explorer: Explorer, nakshatras: Stars, cta: Ending }

/** Everything below the opening scene, in the owner's order and with the owner's words. */
export default function Sections() {
  const { homepage, t } = useApp()
  const h = (s) => (s ? t(s, HI[s]) : s)
  return homepage.sections.filter((s) => s.enabled && SECTIONS[s.id]).map(({ id }) => {
    const S = SECTIONS[id], c = homepage.copy?.[id] || {}
    return <S key={id} title={h(c.title)} text={h(c.text)} button={h(c.button)} to={c.to} steps={c.steps?.map((x) => ({ title: h(x.title), text: h(x.text) }))} />
  })
}
