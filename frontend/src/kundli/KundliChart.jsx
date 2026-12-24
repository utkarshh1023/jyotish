import { useState } from 'react'
import { HOUSES, NAKSHATRAS, PLANETS, SIGNS, name } from '../lib/jyotish'
import { degrees, words } from '../lib/format'

/** Per house: polygon, where planets go, where the sign number goes. 400 x 400 grid. */
const NORTH = [
  ['200,0 300,100 200,200 100,100', 200, 88, 200, 176], ['0,0 200,0 100,100', 100, 34, 100, 82], ['0,0 100,100 0,200', 34, 100, 82, 104], ['100,100 200,200 100,300 0,200', 88, 200, 178, 204],
  ['0,200 100,300 0,400', 34, 300, 82, 304], ['100,300 200,400 0,400', 100, 372, 100, 324], ['200,200 300,300 200,400 100,300', 200, 318, 200, 232], ['300,300 400,400 200,400', 300, 372, 300, 324],
  ['400,200 400,400 300,300', 366, 300, 318, 304], ['300,100 400,200 300,300 200,200', 312, 200, 222, 204], ['400,0 400,200 300,100', 366, 100, 318, 104], ['200,0 400,0 300,100', 300, 34, 300, 82],
]
const SOUTH_CELL = [[1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [0, 1], [0, 0]]
const T = 400 / 3
const EAST = [
  [`${T},0 ${2 * T},0 ${2 * T},${T} ${T},${T}`, 200, 60], [`0,0 ${T},0 ${T},${T}`, 88, 40], [`0,0 ${T},${T} 0,${T}`, 42, 96], [`0,${T} ${T},${T} ${T},${2 * T} 0,${2 * T}`, 66, 196],
  [`0,${2 * T} ${T},${2 * T} 0,400`, 42, 302], [`${T},${2 * T} ${T},400 0,400`, 94, 376], [`${T},${2 * T} ${2 * T},${2 * T} ${2 * T},400 ${T},400`, 200, 330], [`${2 * T},${2 * T} 400,400 ${2 * T},400`, 306, 376],
  [`${2 * T},${2 * T} 400,${2 * T} 400,400`, 358, 302], [`${2 * T},${T} 400,${T} 400,${2 * T} ${2 * T},${2 * T}`, 333, 196], [`400,0 400,${T} ${2 * T},${T}`, 358, 96], [`${2 * T},0 400,0 ${2 * T},${T}`, 310, 40],
]

function cells(style, lagna) {
  if (style === 'north') return NORTH.map(([poly, x, y, nx, ny], h) => ({ poly, x, y, nx, ny, sign: (lagna + h) % 12, house: h + 1 }))
  const base = style === 'south' ? SOUTH_CELL.map(([c, r]) => [`${c * 100},${r * 100} ${c * 100 + 100},${r * 100} ${c * 100 + 100},${r * 100 + 100} ${c * 100},${r * 100 + 100}`, c * 100 + 50, r * 100 + 52]) : EAST
  return base.map(([poly, x, y], sign) => ({ poly, x, y, sign, house: ((sign - lagna + 12) % 12) + 1 }))
}

/**
 * planets: [{name, sign, ...}]. Works for D1 and, with only names and signs, for every divisional chart.
 * North keeps houses fixed and shows sign numbers; South and East keep signs fixed and mark the Lagna.
 */
export default function KundliChart({ style = 'north', lagna, planets, lang = 'en', title, selected, onSelect, id }) {
  const [hover, setHover] = useState(null)
  const list = cells(style, lagna)
  const short = (p) => (lang === 'hi' ? PLANETS[p].shortHi : PLANETS[p].short)
  const full = (p) => {
    const parts = [name(PLANETS[p.name], lang), `${name(SIGNS[p.sign], lang)}${p.degree != null ? ` ${degrees(p.degree)}` : ''}`]
    if (p.nakshatra != null) parts.push(`${name(NAKSHATRAS[p.nakshatra], lang)} ${p.pada}`)
    return parts.join(', ')
  }
  return (
    <svg id={id} viewBox="-2 -2 404 404" className="w-full" role="img" aria-label={title} fontFamily="'Anek Devanagari Variable', sans-serif">
      <rect width="400" height="400" fill="var(--chart-bg, #0e1430)" />
      {list.map((c) => {
        const here = planets.filter((p) => p.sign === c.sign)
        const rows = []
        for (let i = 0; i < here.length; i += here.length > 4 ? 3 : 2) rows.push(here.slice(i, i + (here.length > 4 ? 3 : 2)))
        const size = here.length > 4 ? 14 : 17
        const isLagna = c.house === 1
        return (
          <g key={c.sign} onMouseEnter={() => setHover(c)} onMouseLeave={() => setHover(null)}>
            <polygon points={c.poly} fill={hover?.sign === c.sign ? 'var(--chart-hover, #2a1f63)' : isLagna ? 'var(--chart-lagna, #241a52)' : 'transparent'} stroke="var(--chart-line, #d6b36a)" strokeWidth="1.4" strokeLinejoin="round">
              <title>{`${lang === 'hi' ? 'भाव' : 'House'} ${c.house}: ${name(SIGNS[c.sign], lang)}. ${lang === 'hi' ? HOUSES[c.house - 1].noteHi : HOUSES[c.house - 1].note}`}</title>
            </polygon>
            {style === 'north' ? <text x={c.nx} y={c.ny} textAnchor="middle" fontSize="14" fill="var(--chart-faint, #a9adc6)" pointerEvents="none">{c.sign + 1}</text>
              : <text x={c.x} y={c.y - (style === 'south' ? 34 : 24)} textAnchor="middle" fontSize="11" fill="var(--chart-faint, #a9adc6)" pointerEvents="none">{name(SIGNS[c.sign], lang)}{isLagna ? (lang === 'hi' ? ' (ल)' : ' (Asc)') : ''}</text>}
            {rows.map((row, r) => row.map((p, i) => {
              const x = c.x + (i - (row.length - 1) / 2) * (size * 1.75), y = c.y + (r - (rows.length - 1) / 2) * (size + 3) + 5
              const chosen = selected === p.name
              return (
                <text key={p.name} x={x} y={y} textAnchor="middle" fontSize={size} fontWeight="600" fill={chosen ? 'var(--chart-picked, #fff)' : PLANETS[p.name].tint} textDecoration={chosen ? 'underline' : undefined}
                  {...(onSelect && { role: 'button', tabIndex: 0, style: { cursor: 'pointer' }, 'aria-label': full(p), onClick: () => onSelect(p.name), onKeyDown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(p.name)) })}>
                  {short(p.name)}{p.retrograde && p.name !== 'Rahu' && p.name !== 'Ketu' && <tspan fontSize={size * 0.62} dy={-size * 0.35}>{lang === 'hi' ? 'व' : 'R'}</tspan>}<title>{full(p)}{p.dignity ? `, ${words(p.dignity)}` : ''}</title>
                </text>
              )
            }))}
          </g>
        )
      })}
      <rect width="400" height="400" fill="none" stroke="var(--chart-line, #d6b36a)" strokeWidth="2.5" pointerEvents="none" />
    </svg>
  )
}
