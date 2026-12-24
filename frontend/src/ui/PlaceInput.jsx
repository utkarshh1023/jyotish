import { useEffect, useId, useState } from 'react'
import { get } from '../lib/api'
import { useApp } from '../lib/app'
import { cx } from './kit'

/** Birthplace search. The chosen place carries coordinates and a timezone, so nobody types those by hand. */
export default function PlaceInput({ value, onChange, error, label }) {
  const { t, lang } = useApp()
  const id = useId()
  const [text, setText] = useState(value?.name ? `${value.name}, ${value.country || ''}`.replace(/, $/, '') : '')
  const [list, setList] = useState([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    if (!open || text.trim().length < 2) return
    const timer = setTimeout(() => {
      get('/public/places', { q: text.trim().slice(0, 80) }).then((r) => {
        setList(r); setActive(0)
        setProblem(r.length ? '' : t('No match. Try the nearest larger town.', 'नहीं मिला। पास का बड़ा शहर लिखें।'))
      }).catch(() => setProblem(t('Place search is unavailable right now.', 'स्थान खोज अभी उपलब्ध नहीं है।')))
    }, 200)
    return () => clearTimeout(timer)
  }, [text, open, t])

  const pick = (p) => { onChange(p); setText(`${lang === 'hi' && p.hindi ? p.hindi : p.name}, ${p.country}`); setOpen(false) }
  const keys = (e) => {
    if (!open || !list.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % list.length) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a - 1 + list.length) % list.length) }
    if (e.key === 'Enter') { e.preventDefault(); pick(list[active]) }
    if (e.key === 'Escape') setOpen(false)
  }
  const show = open && text.trim().length >= 2 && (list.length > 0 || problem)
  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1 block font-medium">{label || t('Birthplace', 'जन्म स्थान')}</label>
      <input id={id} className="field" role="combobox" aria-expanded={!!show} aria-controls={`${id}-l`} aria-autocomplete="list" aria-activedescendant={show && list.length ? `${id}-${active}` : undefined} aria-invalid={error ? true : undefined} autoComplete="off"
        placeholder={t('Start typing a city', 'शहर का नाम लिखें')} value={text} onChange={(e) => { setText(e.target.value); setOpen(true); onChange(null) }} onKeyDown={keys} onBlur={() => setTimeout(() => setOpen(false), 150)} />
      {show && (
        <ul id={`${id}-l`} role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-md border border-line bg-ink shadow-2xl shadow-black/60">
          {list.length ? list.map((p, i) => (
            <li key={`${p.latitude}${p.longitude}`} id={`${id}-${i}`} role="option" aria-selected={i === active} onMouseDown={() => pick(p)} className={cx('cursor-pointer px-3 py-2', i === active && 'bg-dusk')}>{p.name}{p.hindi && ` (${p.hindi})`}, <span className="text-haze">{p.country}</span></li>
          )) : <li className="px-3 py-2 text-haze">{problem}</li>}
        </ul>
      )}
      {error && <p className="mt-1 text-[.95rem] text-rose">{error}</p>}
    </div>
  )
}
