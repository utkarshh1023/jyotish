import { Component, lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useApp } from '../lib/app'
import { canRender } from './support'
import { PLANETS, SIGNS, name } from '../lib/jyotish'

const Scene = lazy(() => import('./SkyScene'))

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
/** Flat version of the same sky, for devices without WebGL and while the 3D code loads. */
export function FlatSky({ date, lang, selected }) {
  const [list, setList] = useState([])
  useEffect(() => { let on = true; import('./positions').then((m) => on && setList(m.grahas(date))); return () => { on = false } }, [date])
  const pt = (lon, r) => [200 + Math.cos((lon * Math.PI) / 180) * r, 200 - Math.sin((lon * Math.PI) / 180) * r]
  return (
    <svg viewBox="0 0 400 400" className="mx-auto h-full max-h-[34rem] w-full" role="img" aria-label="Positions of the nine grahas in the zodiac">
      <circle cx="200" cy="200" r="190" fill="none" stroke="var(--color-gold)" strokeOpacity=".6" /><circle cx="200" cy="200" r="152" fill="none" stroke="var(--color-gold)" strokeOpacity=".6" />
      {SIGNS.map((s, i) => { const [a, b] = pt(i * 30, 152), [c, d] = pt(i * 30, 190), [x, y] = pt(i * 30 + 15, 171); return <g key={s.en}><line x1={a} y1={b} x2={c} y2={d} stroke="var(--color-gold)" strokeOpacity=".5" /><text x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize="11" fill="var(--color-moon)">{name(s, lang)}</text></g> })}
      {list.map((p, i) => { const [x, y] = pt(p.longitude, 48 + (i % 5) * 21); return <g key={p.name}><circle cx={x} cy={y} r={selected === p.name ? 8 : 5} fill={PLANETS[p.name].tint} /><text x={x} y={y - 9} textAnchor="middle" fontSize="10" fill="var(--color-moon)">{name(PLANETS[p.name], lang)}</text></g> })}
      <circle cx="200" cy="200" r="7" fill="#4f86c6" />
    </svg>
  )
}

class Guard extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

export default function Sky(props) {
  const { theme } = useApp()
  const date = useMemo(() => props.date ?? new Date(), [props.date])
  const flat = <FlatSky date={date} lang={props.lang} selected={props.selected} />
  if (!canRender()) return flat
  return <Guard fallback={flat}><Suspense fallback={null}><Scene key={theme} {...props} light={theme === 'light'} date={date} still={reduced()} /></Suspense></Guard>
}
