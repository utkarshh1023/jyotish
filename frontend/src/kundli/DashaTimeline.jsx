import { useMemo, useState } from 'react'
import { PLANETS, name } from '../lib/jyotish'
import { day } from '../lib/format'
import { cx } from '../ui/kit'

const now = Date.now()
const running = (p) => now >= Date.parse(p.start) && now < Date.parse(p.end)

export default function DashaTimeline({ dashas, birth, lang, t }) {
  const [maha, setMaha] = useState(() => Math.max(0, dashas.findIndex(running)))
  const [antar, setAntar] = useState(null)
  const born = Date.parse(birth)
  const spans = useMemo(() => dashas.map((d) => ({ ...d, from: Math.max(born, Date.parse(d.start)), to: Date.parse(d.end) })), [dashas, born])
  const total = spans.at(-1).to - born, m = spans[maha]
  const Row = ({ p, on, onClick, open }) => (
    <button type="button" onClick={onClick} aria-expanded={open} className={cx('flex w-full items-center gap-3 rounded px-3 py-2 text-left', on ? 'bg-gold/15' : 'hover:bg-dusk')}>
      <span className="size-3 shrink-0 rounded-full" style={{ background: PLANETS[p.lord].tint }} />
      <span className="w-20 font-medium">{name(PLANETS[p.lord], lang)}</span>
      <span className="text-haze">{day(p.start, lang)} {t('to', 'से')} {day(p.end, lang)}</span>
      {on && <span className="ml-auto text-gold">{t('Now', 'अभी')}</span>}
    </button>
  )
  return (
    <div>
      <div className="flex h-14 w-full overflow-hidden rounded-md" role="group" aria-label={t('Mahadasha timeline', 'महादशा समयरेखा')}>
        {spans.map((d, i) => (
          <button key={d.lord} type="button" onClick={() => { setMaha(i); setAntar(null) }} aria-pressed={maha === i} title={`${name(PLANETS[d.lord], lang)}: ${day(d.start, lang)} – ${day(d.end, lang)}`}
            className={cx('dasha relative grid min-w-0 place-items-center border-r border-night font-semibold text-night', maha === i ? 'opacity-100' : 'opacity-60 hover:opacity-85')} style={{ width: `${((d.to - d.from) / total) * 100}%`, background: PLANETS[d.lord].tint }}>
            <span className="truncate px-1 text-[.95rem]">{lang === 'hi' ? PLANETS[d.lord].shortHi : PLANETS[d.lord].short}</span>
          </button>
        ))}
      </div>
      <div className="relative h-5">{now > born && now < born + total && <span className="absolute top-0 -translate-x-1/2 text-[.9rem] text-gold" style={{ left: `${((now - born) / total) * 100}%` }}>▲</span>}</div>
      <h3 className="mt-3">{name(PLANETS[m.lord], lang)} {t('Mahadasha', 'महादशा')}</h3>
      <p className="mb-3 text-haze">{lang === 'hi' ? PLANETS[m.lord].noteHi : PLANETS[m.lord].note}</p>
      <div className="grid gap-x-6 md:grid-cols-2">
        {m.sub.map((a, i) => (
          <div key={a.lord}>
            <Row p={a} on={running(a)} open={antar === i} onClick={() => setAntar(antar === i ? null : i)} />
            {antar === i && <div className="mb-2 ml-5 border-l border-line pl-2">{a.sub.map((p) => <div key={p.lord} className={cx('flex gap-3 px-2 py-1 text-[1rem]', running(p) && 'text-gold')}><span className="w-20">{name(PLANETS[p.lord], lang)}</span><span className="text-haze">{day(p.start, lang)} – {day(p.end, lang)}</span></div>)}</div>}
          </div>
        ))}
      </div>
    </div>
  )
}
