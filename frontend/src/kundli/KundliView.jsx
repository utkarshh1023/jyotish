import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import toast from 'react-hot-toast'
import { get } from '../lib/api'
import { useApp } from '../lib/app'
import { degrees, words } from '../lib/format'
import { HOUSES, NAKSHATRAS, PLANETS, SIGNS, name } from '../lib/jyotish'
import { Button, Load, Tabs, cx } from '../ui/kit'
import DashaTimeline from './DashaTimeline'
import KundliChart from './KundliChart'

const DIGNITY = { EXALTED: 'उच्च', DEBILITATED: 'नीच', OWN: 'स्वराशि' }
const VARGA = { D1: ['Birth chart', 'लग्न कुंडली'], D9: ['Navamsa: marriage', 'नवमांश: विवाह'], D10: ['Dashamsa: career', 'दशमांश: कर्म'], D7: ['Saptamsa: children', 'सप्तमांश: संतान'], D12: ['Dwadashamsa: parents', 'द्वादशांश: माता-पिता'] }

export default function KundliView({ chart, birth }) {
  const { t, lang, astrology } = useApp()
  const [style, setStyle] = useState(astrology.chartStyles[0] || 'north')
  const [planet, setPlanet] = useState('Moon')
  const [varga, setVarga] = useState('D1')
  const [busy, setBusy] = useState(false)
  const moon = chart.planets.find((p) => p.name === 'Moon'), p = chart.planets.find((x) => x.name === planet)
  const v = chart.vargas[varga]
  const drawn = varga === 'D1' ? chart.planets : Object.entries(v.planets).map(([n, sign]) => ({ name: n, sign }))
  const transits = useQuery({ queryKey: ['public', 'transits', moon.sign], queryFn: () => get('/kundli/transits', { from: moon.sign }), staleTime: 36e5 })
  const state = (x) => [x.retrograde && x.name !== 'Rahu' && x.name !== 'Ketu' && t('Retrograde', 'वक्री'), x.combust && t('Combust', 'अस्त'), x.dignity && t(words(x.dignity), DIGNITY[x.dignity])].filter(Boolean).join(', ')

  async function pdf() {
    setBusy(true)
    try { await (await import('./pdf')).kundliPdf(chart, birth, style) } catch { toast.error(t('The PDF could not be created. Please try again.', 'PDF नहीं बन सका। फिर कोशिश करें।')) } finally { setBusy(false) }
  }
  const fact = (label, value) => <div className="border-l-2 border-gold/60 pl-4"><dt className="text-haze">{label}</dt><dd className="font-display text-xl">{value}</dd></div>

  return (
    <div className="space-y-14">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><h2>{birth.label || t('Your Kundli', 'आपकी कुंडली')}</h2><p className="mt-1 text-haze">{birth.date}, {birth.time}, {birth.place.name} (UTC{chart.utcOffset})</p></div>
          <Button kind="line" onClick={pdf} busy={busy}><Download className="size-4" />{t('Download PDF', 'PDF डाउनलोड')}</Button>
        </div>
        {chart.notes.map((n) => <p key={n} className="mt-3 text-gold">{n}</p>)}
        <dl className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {fact(t('Lagna', 'लग्न'), `${name(SIGNS[chart.lagna.sign], lang)} ${degrees(chart.lagna.degree)}`)}
          {fact(t('Moon sign', 'चंद्र राशि'), name(SIGNS[moon.sign], lang))}
          {fact(t('Birth star', 'जन्म नक्षत्र'), `${name(NAKSHATRAS[moon.nakshatra], lang)}, ${t('pada', 'चरण')} ${moon.pada}`)}
          {fact(t('Running dasha', 'वर्तमान दशा'), chart.currentDasha.map((d) => name(PLANETS[d.lord], lang)).join(' / ') || '–')}
        </dl>
      </div>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div>
          <div className="mb-4 space-y-3">
            <Tabs label={t('Chart style', 'कुंडली शैली')} value={style} onChange={setStyle} options={astrology.chartStyles.map((s) => [s, { north: t('North Indian', 'उत्तर भारतीय'), south: t('South Indian', 'दक्षिण भारतीय'), east: t('East Indian', 'पूर्व भारतीय') }[s]])} />
            <label className="flex items-center gap-3 text-haze">{t('Divisional chart', 'वर्ग कुंडली')}
              <select className="field max-w-64" value={varga} onChange={(e) => setVarga(e.target.value)}>{[...new Set([...astrology.vargas, ...Object.keys(chart.vargas)])].map((d) => <option key={d} value={d}>{d}{VARGA[d] ? ` ${t(...VARGA[d])}` : ''}</option>)}</select>
            </label>
          </div>
          <KundliChart id="kundli-main" style={style} lagna={v.lagna} planets={drawn} lang={lang} title={`${varga} ${t('chart', 'कुंडली')}`} selected={planet} onSelect={setPlanet} />
          <p className="mt-2 text-haze">{t('Select a planet to read its placement.', 'विवरण के लिए ग्रह चुनें।')}</p>
        </div>
        <div className="panel self-start p-6">
          <h3 className="flex items-center gap-3 text-2xl"><span className="size-4 rounded-full" style={{ background: PLANETS[planet].tint }} />{name(PLANETS[planet], lang)}</h3>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
            {[[t('Position', 'स्थिति'), `${name(SIGNS[p.sign], lang)} ${degrees(p.degree)}`], [t('House', 'भाव'), p.house], [t('Nakshatra', 'नक्षत्र'), `${name(NAKSHATRAS[p.nakshatra], lang)} ${p.pada}, ${t('lord', 'स्वामी')} ${name(PLANETS[p.nakshatraLord], lang)}`], [t('Sign lord', 'राशि स्वामी'), name(PLANETS[p.signLord], lang)], [t('Daily motion', 'दैनिक गति'), `${p.speed.toFixed(2)}°`], [t('Condition', 'अवस्था'), state(p) || t('Ordinary', 'सामान्य')]].map(([a, b]) => <div key={a} className="contents"><dt className="text-haze">{a}</dt><dd>{b}</dd></div>)}
          </dl>
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-haze">{t('Traditionally read as', 'पारंपरिक अर्थ')}</p>
            <p className="mt-1">{t(`${PLANETS[planet].note}, expressed through ${SIGNS[p.sign].en} (${SIGNS[p.sign].note.toLowerCase()}), in the area of ${HOUSES[p.house - 1].note.toLowerCase()}.`, `${PLANETS[planet].noteHi} का प्रभाव ${SIGNS[p.sign].hi} राशि (${SIGNS[p.sign].noteHi}) के माध्यम से ${HOUSES[p.house - 1].noteHi} के क्षेत्र में।`)}</p>
          </div>
          <Button to="/ai-astrology" className="mt-6 w-full">{t('Ask the AI about this chart', 'इस कुंडली पर AI से पूछें')}</Button>
        </div>
      </div>

      <div>
        <h2 className="mb-4 text-2xl">{t('Planetary positions', 'ग्रह स्थिति')}</h2>
        <div className="overflow-x-auto"><table className="w-full min-w-[44rem] text-left">
          <thead className="border-b border-gold/50 text-haze"><tr>{[t('Graha', 'ग्रह'), t('Sign', 'राशि'), t('Degree', 'अंश'), t('House', 'भाव'), t('Nakshatra', 'नक्षत्र'), t('Condition', 'अवस्था')].map((h) => <th key={h} className="py-2 pr-4 font-medium">{h}</th>)}</tr></thead>
          <tbody>{chart.planets.map((x) => <tr key={x.name} className="border-b border-line"><td className="py-2 pr-4"><button type="button" className="link" onClick={() => setPlanet(x.name)}>{name(PLANETS[x.name], lang)}</button></td><td className="pr-4">{name(SIGNS[x.sign], lang)}</td><td className="pr-4 tabular-nums">{degrees(x.degree)}</td><td className="pr-4">{x.house}</td><td className="pr-4">{name(NAKSHATRAS[x.nakshatra], lang)} {x.pada}</td><td>{state(x)}</td></tr>)}</tbody>
        </table></div>
      </div>

      <div>
        <h2 className="mb-4 text-2xl">{t('Houses and their lords', 'भाव और भावेश')}</h2>
        <ol className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">{chart.houses.map((h) => <li key={h.number} className="border-b border-line py-3"><b>{h.number}. {name(SIGNS[h.sign], lang)}</b> <span className="text-haze">{t(HOUSES[h.number - 1].note, HOUSES[h.number - 1].noteHi)}</span><br />{t(`Lord ${PLANETS[h.lord].en} in house ${h.lordHouse}`, `स्वामी ${PLANETS[h.lord].hi}, भाव ${h.lordHouse} में`)}</li>)}</ol>
      </div>

      <div><h2 className="mb-4 text-2xl">{t('Vimshottari dasha', 'विंशोत्तरी दशा')}</h2><DashaTimeline dashas={chart.dashas} birth={chart.birthUtc} lang={lang} t={t} /></div>

      <div>
        <h2 className="text-2xl">{t('Today’s transits from your Moon', 'चंद्र राशि से आज का गोचर')}</h2>
        <Load q={transits}>{(list) => <div className="mt-5 grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-5 lg:grid-cols-9">{list.map((x) => <div key={x.name} className="bg-night p-3 text-center"><div className="font-semibold" style={{ color: PLANETS[x.name].tint }}>{name(PLANETS[x.name], lang)}</div><div>{name(SIGNS[x.sign], lang)}</div><div className="text-haze">{t('House', 'भाव')} {x.house}</div></div>)}</div>}</Load>
      </div>
      <p className={cx('border-t border-line pt-5 text-haze')}>{t(`Positions are calculated with the ${chart.ayanamsaName.toLowerCase()} ayanamsa (${chart.ayanamsa.toFixed(4)}°), whole-sign houses and the mean node, engine ${chart.engineVersion}. Meanings are traditional interpretation, not established science.`, `गणना ${chart.ayanamsaName} अयनांश (${chart.ayanamsa.toFixed(4)}°), संपूर्ण राशि भाव और मध्यम राहु से। अर्थ पारंपरिक मान्यता हैं, वैज्ञानिक तथ्य नहीं।`)}</p>
    </div>
  )
}
