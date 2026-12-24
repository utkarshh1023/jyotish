import { useMemo, useState } from 'react'
import { useApp } from '../../lib/app'
import { HOUSES, NAKSHATRAS, PLANETS, SIGNS, name } from '../../lib/jyotish'
import Sky from '../../sky/Sky'
import { Button, Tabs } from '../../ui/kit'

export default function Explorer() {
  const { t, lang } = useApp()
  const [mode, setMode] = useState('planets')
  const [pick, setPick] = useState({ planets: 'Moon', signs: null, nakshatras: null, houses: 0 })
  const [ref] = useState(() => new Date())
  const [asc, setAsc] = useState(0)
  const sel = pick[mode]
  const card = useMemo(() => {
    if (sel == null) return null
    if (mode === 'planets') { const p = PLANETS[sel]; return [name(p, lang), t(p.note, p.noteHi), lang === 'hi' ? '' : `${p.sa} (${p.hi})`] }
    if (mode === 'signs') { const s = SIGNS[sel]; return [name(s, lang), t(s.note, s.noteHi), lang === 'hi' ? '' : `${s.sa} (${s.hi}), ${s.element}`] }
    if (mode === 'nakshatras') { const n = NAKSHATRAS[sel]; return [name(n, lang), t(n.note, ''), `${t('Ruled by', 'स्वामी')} ${name(PLANETS[n.lord], lang)}`] }
    return [t(`House ${sel + 1}`, `भाव ${sel + 1}`), t(HOUSES[sel].note, HOUSES[sel].noteHi), `${t('In', 'राशि')} ${name(SIGNS[(sel + asc) % 12], lang)}`]
  }, [mode, sel, lang, t, asc])
  const items = mode === 'planets' ? Object.keys(PLANETS).map((k) => [k, name(PLANETS[k], lang)]) : mode === 'signs' ? SIGNS.map((s, i) => [i, name(s, lang)]) : mode === 'nakshatras' ? NAKSHATRAS.map((n, i) => [i, name(n, lang)]) : HOUSES.map((_, i) => [i, t(`House ${i + 1}`, `भाव ${i + 1}`)])
  return (
    <section className="relative overflow-hidden py-20 md:py-28">
      <div className="wrap grid items-center gap-10 lg:grid-cols-[1fr_1.35fr]">
        <div>
          <h2>{t('The sky over your head, right now', 'इस क्षण का आकाश')}</h2>
          <p className="mt-4 text-haze">{t('Earth sits at the centre, as in a Kundli. Turn the wheel, then select a graha, sign, star or house.', 'कुंडली की तरह पृथ्वी केंद्र में है। चक्र घुमाएँ और कोई ग्रह, राशि, नक्षत्र या भाव चुनें।')}</p>
          <div className="mt-6"><Tabs label={t('Show', 'दिखाएँ')} value={mode} onChange={setMode} options={[['planets', t('9 grahas', '9 ग्रह')], ['signs', t('12 signs', '12 राशियाँ')], ['nakshatras', t('27 nakshatras', '27 नक्षत्र')], ['houses', t('12 houses', '12 भाव')]]} /></div>
          <label className="mt-5 block"><span className="mb-1 block text-haze">{t('Choose from a list', 'सूची से चुनें')}</span><select className="field" value={sel ?? ''} onChange={(e) => setPick({ ...pick, [mode]: mode === 'planets' ? e.target.value : e.target.value === '' ? null : Number(e.target.value) })}>{sel == null && <option value="">–</option>}{items.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          {mode === 'houses' && <label className="mt-4 block"><span className="mb-1 block text-haze">{t('Lagna (first house) in', 'लग्न राशि')}</span><select className="field" value={asc} onChange={(e) => setAsc(Number(e.target.value))}>{SIGNS.map((s, i) => <option key={s.en} value={i}>{name(s, lang)}</option>)}</select></label>}
          {card && <div className="mt-6 glass p-6" aria-live="polite"><h3 className="text-2xl">{card[0]}</h3>{card[2] && <p className="text-haze">{card[2]}</p>}<p className="mt-2 text-lg">{card[1]}</p></div>}
          <Button to="/kundli" className="mt-8">{t('See where they were at your birth', 'अपने जन्म के समय की स्थिति देखें')}</Button>
        </div>
        <div className="h-[26rem] [mask-image:radial-gradient(closest-side,black_82%,transparent)] md:h-[38rem]"><Sky mode={mode} date={ref} selected={sel} onSelect={(v) => setPick((p) => ({ ...p, [mode]: v }))} lang={lang} firstSign={asc} /></div>
      </div>
    </section>
  )
}
