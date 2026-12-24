import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../../lib/app'
import { HOUSES, NAKSHATRAS, PLANETS, SIGNS, name } from '../../lib/jyotish'
import KundliChart from '../../kundli/KundliChart'
import Jewel, { STONE } from '../../ui/Jewel'
import { Button, cx } from '../../ui/kit'
import { Lift, Rise, calm } from '../../ui/motion'

const RULES = { Sun: [4], Moon: [3], Mars: [0, 7], Mercury: [2, 5], Jupiter: [8, 11], Venus: [1, 6], Saturn: [9, 10], Rahu: [], Ketu: [] } // signs each graha rules
const DIGNITY = { Sun: [0, 6], Moon: [1, 7], Mars: [9, 3], Mercury: [5, 11], Jupiter: [3, 9], Venus: [11, 5], Saturn: [6, 0] } // exalted in, debilitated in

/**
 * The network the AI is given, drawn from a real calculation for this minute: which house each graha stands in (solid) and
 * which houses it rules (dotted). Choose a graha to follow its links.
 */
export default function Mind({ title, text }) {
  const { t, lang } = useApp()
  const [sky, setSky] = useState(null), [pick, setPick] = useState('Moon'), [hands, setHands] = useState(false)
  const box = useRef()
  useEffect(() => {
    let on = true
    const load = () => import('../../sky/positions').then((m) => { if (!on) return; const now = new Date(); setSky({ now, lagna: Math.floor(m.lagna(now, 28.6139, 77.209) / 30), list: m.grahas(now) }) })
    load()
    const timer = setInterval(load, 60_000)
    return () => { on = false; clearInterval(timer) }
  }, [])
  const list = useMemo(() => sky?.list.map((g) => { const sign = Math.floor(g.longitude / 30); return { name: g.name, sign, degree: g.longitude % 30, star: Math.floor((g.longitude * 27) / 360), house: (sign - sky.lagna + 12) % 12, rules: RULES[g.name].map((s) => (s - sky.lagna + 12) % 12).sort((a, b) => a - b), state: DIGNITY[g.name]?.indexOf(sign) } }), [sky])
  // Until someone takes over, it walks through the nine by itself while on screen.
  useEffect(() => {
    if (!list || hands || calm()) return
    let seen = false
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting }, { threshold: 0.3 })
    io.observe(box.current)
    const names = list.map((g) => g.name), timer = setInterval(() => { if (seen) setPick((p) => names[(names.indexOf(p) + 1) % 9]) }, 3200)
    return () => { io.disconnect(); clearInterval(timer) }
  }, [list, hands])
  const g = list?.find((x) => x.name === pick)
  const choose = (p) => { setHands(true); setPick(p) }
  const py = (i) => 34 + i * 47, hy = (i) => 20 + i * 36.4
  const curve = (a, b) => `M112 ${py(a)}C200 ${py(a)} 236 ${hy(b)} 330 ${hy(b)}`
  const near = (h) => t(HOUSES[h].note, HOUSES[h].noteHi)
  return (
    <section className="relative overflow-hidden py-24 md:py-36">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_60%_55%,color-mix(in_srgb,var(--color-violet)_26%,transparent),transparent)]" aria-hidden />
      <div className="wrap" ref={box}>
        <Rise text={title} className="max-w-5xl !text-[clamp(2.2rem,5.4vw,4.6rem)]" />
        <p className="mt-6 max-w-2xl text-lg text-haze">{text}</p>
        <div className="mt-14 grid min-h-[34rem] items-center gap-8 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)_minmax(0,20rem)]">
          {list && <>
            <Lift className="mx-auto w-full max-w-sm"><figure className="glass overflow-hidden p-4"><KundliChart lagna={sky.lagna} planets={list} selected={pick} onSelect={choose} lang={lang} title={t('Chart of this moment for New Delhi', 'नई दिल्ली की इस क्षण की कुंडली')} /><figcaption className="mt-3 text-haze">{t('New Delhi', 'नई दिल्ली')}, {sky.now.toLocaleTimeString(lang === 'hi' ? 'hi-IN' : 'en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}</figcaption></figure></Lift>
            <Lift i={1} className="mx-auto w-full max-w-xl">
              <svg viewBox="0 0 470 444" className="w-full" role="group" aria-label={t('Links between the nine grahas and the twelve houses', 'नौ ग्रह और बारह भावों के संबंध')}>
                {list.map((x, i) => <g key={x.name} fill="none" stroke={PLANETS[x.name].tint} opacity={pick === x.name ? 1 : 0.14} className="transition-opacity duration-500"><path d={curve(i, x.house)} strokeWidth={pick === x.name ? 2.6 : 1.2} />{x.rules.map((h) => <path key={h} d={curve(i, h)} strokeWidth="1.500" className={cx(pick === x.name && 'flow')} strokeDasharray="5 9" />)}</g>)}
                {list.map((x, i) => <g key={x.name} role="button" tabIndex={0} aria-pressed={pick === x.name} aria-label={name(PLANETS[x.name], lang)} onClick={() => choose(x.name)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), choose(x.name))} className="cursor-pointer"><rect x="0" y={py(i) - 21} width="124" height="42" fill="transparent" /><circle cx="104" cy={py(i)} r={pick === x.name ? 11 : 7} fill={PLANETS[x.name].tint} className="transition-all duration-300" />{pick === x.name && <circle cx="104" cy={py(i)} r="17" fill="none" stroke={PLANETS[x.name].tint} opacity=".5" />}<text x="82" y={py(i) + 5.500} textAnchor="end" fontSize="16" fontWeight={pick === x.name ? 700 : 400} fill="var(--color-moon)">{name(PLANETS[x.name], lang)}</text></g>)}
                {HOUSES.map((_, h) => { const on = g.house === h || g.rules.includes(h); return <g key={h}><rect x="323" y={hy(h) - 7} width="14" height="14" transform={`rotate(45 330 ${hy(h)})`} fill={g.house === h ? PLANETS[pick].tint : 'var(--color-ink)'} stroke={on ? PLANETS[pick].tint : 'var(--color-line)'} strokeWidth="1.600" className="transition-colors duration-500" /><text x="350" y={hy(h) + 5} fontSize="14.500" fill={on ? 'var(--color-moon)' : 'var(--color-haze)'} fontWeight={on ? 600 : 400}>{h + 1}. {near(h).split(/,| and /)[0]}</text></g> })}
              </svg>
            </Lift>
            <Lift i={2} className="grid gap-4 [perspective:900px]" aria-live={hands ? 'polite' : 'off'}>
              <div key={pick} className="case relative overflow-hidden rounded-[1.4rem] border border-line p-6 pr-32 shadow-(--lift)" style={{ '--glow': STONE[pick][1] }}><Jewel name={STONE[pick][0]} sizes="140px" className="page absolute -top-3 -right-5 w-36" /><h3 className="!text-3xl" style={{ color: PLANETS[pick].tint }}>{name(PLANETS[pick], lang)}</h3><p className="mt-2 text-lg">{t(`${name(SIGNS[g.sign], lang)} ${Math.floor(g.degree)}°, ${NAKSHATRAS[g.star].en}`, `${SIGNS[g.sign].hi} ${Math.floor(g.degree)}°, ${NAKSHATRAS[g.star].hi}`)}{g.state === 0 ? t(', exalted', ', उच्च') : g.state === 1 ? t(', debilitated', ', नीच') : ''}</p><p className="mt-1 text-haze">{t(PLANETS[pick].note, PLANETS[pick].noteHi)}</p></div>
              <div className="glass p-6"><p className="text-haze">{t(`Stands in house ${g.house + 1}`, `भाव ${g.house + 1} में स्थित`)}</p><p className="text-lg">{near(g.house)}</p>{g.rules.length > 0 && <><p className="mt-3 text-haze">{t(`Rules house ${g.rules.map((h) => h + 1).join(' and ')}`, `भाव ${g.rules.map((h) => h + 1).join(' और ')} का स्वामी`)}</p><p>{g.rules.map(near).join('. ')}</p></>}</div>
              <p className="text-haze">{t('These are the facts the AI is handed. The meaning it gives them follows tradition, not proof.', 'AI को यही तथ्य दिए जाते हैं। अर्थ परंपरा के अनुसार हैं, प्रमाण नहीं।')}</p>
              <Button to="/ai-astrology" className="justify-self-start">{t('Ask about your own chart', 'अपनी कुंडली पर पूछें')}</Button>
            </Lift>
          </>}
        </div>
      </div>
    </section>
  )
}
