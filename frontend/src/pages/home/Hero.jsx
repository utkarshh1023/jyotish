import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useApp } from '../../lib/app'
import { HI } from '../../lib/home'
import { day, indiaDate } from '../../lib/format'
import { NAKSHATRAS, PLANETS, SIGNS, name } from '../../lib/jyotish'
import { canRender } from '../../sky/support'
import { Button, cx } from '../../ui/kit'
import { Lift, Magnet, Rise, calm } from '../../ui/motion'

const Cosmos = lazy(() => import('../../sky/Cosmos'))

/** What stands in for the 3D scene while it loads, and stays where it cannot run. */
function Drawn({ gone }) {
  const line = (deg, a, b) => { const r = (deg * Math.PI) / 180; return { x1: 300 + Math.cos(r) * a, y1: 300 + Math.sin(r) * a, x2: 300 + Math.cos(r) * b, y2: 300 + Math.sin(r) * b } }
  return (
    <svg viewBox="0 0 600 600" aria-hidden="true" className={cx('absolute top-[8svh] left-1/2 size-[130vw] max-h-[70svh] -translate-x-1/2 text-gold transition-opacity duration-1000 lg:top-1/2 lg:left-[70%] lg:size-[84svh] lg:max-h-none lg:-translate-y-1/2', gone ? 'opacity-0' : 'opacity-45')} fill="none" stroke="currentColor">
      {[290, 262].map((r) => <circle key={r} cx="300" cy="300" r={r} />)}{[90, 180, 250].map((r) => <ellipse key={r} cx="300" cy="300" rx={r} ry="262" opacity=".3" />)}
      {Array.from({ length: 108 }, (_, i) => <line key={i} {...line((i * 10) / 3, i % 9 ? 276 : 262, 290)} opacity=".7" />)}
      <path d="M200 200h200v200H200Z M200 200 400 400 M400 200 200 400 M300 200 400 300 300 400 200 300Z" strokeWidth="1.6" />
    </svg>
  )
}

/** Opening view and philosophy share one 3D scene: scrolling flies the camera through it while the words pass by. */
export default function Hero({ chapters }) {
  const { homepage: { hero }, lang, t, theme } = useApp()
  const h = (s) => t(s, HI[s])
  const root = useRef(), story = useRef(0)
  const [go, setGo] = useState(false), [ready, setReady] = useState(false), [picked, setPicked] = useState(null)
  const [born, setBorn] = useState(''), [now] = useState(() => new Date())
  const date = useMemo(() => (born ? new Date(`${born}T12:00:00+05:30`) : now), [born, now])
  const [sky, setSky] = useState(null)
  const still = calm(), show = hero.show3d && canRender()

  // The words paint first. The 3D code is fetched once the page is idle, so it never holds the page back.
  useEffect(() => {
    if (!show) return
    let timer, gone
    const start = () => { if (!gone) setGo(true) }
    // A phone gets the drawn sky at once and the 3D one as soon as it is touched, or when it has had a moment to settle.
    const slow = window.innerWidth < 768
    const wait = () => { timer = setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(start, { timeout: 1500 }) : start()), slow ? 2200 : 250) }
    const touch = ['pointerdown', 'touchstart', 'scroll']
    if (slow) touch.forEach((e) => window.addEventListener(e, start, { once: true, passive: true }))
    if (document.readyState === 'complete') wait(); else window.addEventListener('load', wait, { once: true })
    return () => { gone = true; clearTimeout(timer); window.removeEventListener('load', wait); touch.forEach((e) => window.removeEventListener(e, start)) }
  }, [show])
  useEffect(() => {
    if (!go || still || !chapters.length) return
    let trigger, gone
    import('../../lib/scroll').then(({ ScrollTrigger }) => { if (!gone) trigger = ScrollTrigger.create({ trigger: root.current, start: 'top top', end: 'bottom bottom', scrub: true, onUpdate: (s) => { story.current = (s.progress * chapters.length) / 3 }, onLeave: () => setPicked(null) }) })
    return () => { gone = true; trigger?.kill(); story.current = 0 }
  }, [go, still, chapters.length])
  useEffect(() => { let on = true; if (picked) import('../../sky/positions').then((m) => on && setSky(m.grahas(date).find((g) => g.name === picked))); return () => { on = false } }, [picked, date])

  return (
    <section ref={root} className="relative -mt-18">
      <div className="sticky top-0 h-lvh overflow-hidden sky-hero">
        {hero.backgroundUrl && <img src={hero.backgroundUrl} alt="" className="absolute inset-0 size-full object-cover opacity-45" />}
        {hero.show3d && <Drawn gone={ready} />}
        {go && <Suspense fallback={null}><div className={cx('absolute inset-0 transition-opacity duration-1000', !ready && 'opacity-0')}><Cosmos key={theme} date={date} lang={lang} story={story} light={theme === 'light'} still={still} picked={picked} onPick={(p) => setPicked((x) => (x === p ? null : p))} onReady={() => setReady(true)} /></div></Suspense>}
        <div className="pointer-events-none absolute inset-0 sky-veil" />
      </div>
      <div className="pointer-events-none relative z-10 -mt-[100lvh]">
        <div className="wrap relative flex min-h-svh flex-col justify-end pt-24 pb-8 lg:justify-center lg:pb-10">
          <div className="max-w-[54rem]">
            <Rise as="h1" text={[h(hero.title), h(hero.titleAccent)]} className="!text-[clamp(2.05rem,4.4vw,4.200rem)] !leading-[1.06]" />
            <p className="mt-4 max-w-xl lg:max-xl:max-w-md text-lg text-moon/90 sm:mt-6 sm:text-xl">{h(hero.subtitle)}</p>
            <div className="pointer-events-auto mt-6 flex flex-wrap gap-3 sm:mt-8">{hero.ctas?.map((c, i) => <Magnet key={c.to + c.label}><Button to={c.to} kind={i ? 'line' : 'gold'} className="max-sm:!px-5 sm:!min-h-13 sm:!px-7">{h(c.label)}</Button></Magnet>)}</div>
          </div>
          {show && <div className="pointer-events-auto mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 max-sm:text-base sm:mt-9 lg:absolute lg:bottom-10">
            <label htmlFor="sky-date">{t('Set this sky to your birth date', 'आकाश को अपनी जन्म तिथि पर ले जाएँ')}</label>
            <input id="sky-date" type="date" className="field !min-h-11 !w-auto" min="1900-01-01" max={indiaDate()} value={born} onChange={(e) => { const v = e.target.value; if (!v || (v >= '1900-01-01' && v <= '2100-12-31')) setBorn(v) }} />
            {born && <Button size="sm" to={`/kundli?date=${born}`}>{t('See this Kundli', 'यह कुंडली देखें')}</Button>}
            <span className="sr-only" aria-live="polite">{t(`Planets shown for ${day(date)}`, `${day(date, 'hi')} की ग्रह स्थिति`)}</span>
          </div>}
        </div>
        {chapters.map((c, i) => (
          <div key={i} className="wrap flex min-h-[112svh] items-end pb-24 lg:items-center lg:pb-0">
            <div className="max-w-xl"><Rise text={h(c.title)} className="!text-[clamp(2.3rem,5vw,4.4rem)]" /><Lift as="p" i={3} className="mt-6 text-xl text-moon/85">{h(c.text)}</Lift></div>
          </div>))}
      </div>
      {picked && sky && <div className="glass fixed right-4 bottom-4 z-30 w-[min(22rem,calc(100%-2rem))] p-5 lg:right-10 lg:bottom-10" role="status">
        <div className="flex items-start justify-between gap-3"><h2 className="!text-2xl" style={{ color: PLANETS[picked].tint }}>{name(PLANETS[picked], lang)}</h2><button type="button" className="-mt-1 -mr-1 grid size-9 place-items-center rounded-full hover:bg-violet/25" aria-label={t('Close', 'बंद करें')} onClick={() => setPicked(null)}><X className="size-5" /></button></div>
        <p>{t('In', '')} {name(SIGNS[Math.floor(sky.longitude / 30)], lang)} {Math.floor(sky.longitude % 30)}°, {name(NAKSHATRAS[Math.floor((sky.longitude * 27) / 360)], lang)}</p><p className="mt-1 text-haze">{t(PLANETS[picked].note, PLANETS[picked].noteHi)}</p>
      </div>}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 sky-foot" />
    </section>
  )
}
