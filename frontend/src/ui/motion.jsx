/* eslint-disable react-refresh/only-export-components */
import { useEffect, useRef } from 'react'
import { cx } from './kit'

const media = (q) => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches
export const calm = () => media('(prefers-reduced-motion: reduce)')
export const desktop = () => media('(min-width: 64rem) and (pointer: fine)')

let io
const seen = new WeakMap()
/** Runs once, when the element first comes into view. */
export function onView(el, fn, margin) {
  if (typeof IntersectionObserver === 'undefined') { fn(); return () => {} }
  if (margin) { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { o.disconnect(); fn() } }, { rootMargin: margin }); o.observe(el); return () => o.disconnect() }
  io ??= new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); seen.get(e.target)?.() } }), { rootMargin: '0px 0px -8% 0px' })
  seen.set(el, fn)
  io.observe(el)
  return () => io.unobserve(el)
}

/** A block that comes up out of the page. `i` staggers neighbours. */
export function Lift({ as: As = 'div', i = 0, className, style, children, ...rest }) {
  const ref = useRef()
  useEffect(() => onView(ref.current, () => ref.current?.classList.add('shown')), [])
  return <As ref={ref} className={cx('lift', className)} style={{ '--i': i, ...style }} {...rest}>{children}</As>
}

/** A heading whose words rise out of their own line. Screen readers get ordinary text. */
export function Rise({ as: As = 'h2', text, from = 0, className, children, ...rest }) {
  const ref = useRef()
  useEffect(() => onView(ref.current, () => ref.current?.classList.add('shown')), [])
  let n = from
  return <As ref={ref} className={className} {...rest}>{[].concat(text).map((line, l) => <span key={l} className="block">{line.split(' ').map((w, k) => <span key={k}>{k > 0 && ' '}<span className="rise"><span style={{ '--i': n++ }}>{w}</span></span></span>)}</span>)}{children}</As>
}

/** 3D tilt towards the pointer, with a light that follows it. Fine pointers only, and no React work while moving. */
export function Tilt({ as: As = 'div', max = 9, aura, className, style, children, ...rest }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    if (calm() || !media('(hover: hover) and (pointer: fine)')) return
    let frame = 0
    const move = (e) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
        el.classList.add('live')
        el.style.setProperty('--ry', ((x - 0.5) * max * 2).toFixed(2)); el.style.setProperty('--rx', ((0.5 - y) * max * 2).toFixed(2))
        el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`); el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`)
      })
    }
    const leave = () => { cancelAnimationFrame(frame); el.classList.remove('live'); el.style.setProperty('--rx', 0); el.style.setProperty('--ry', 0) }
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', leave)
    return () => { cancelAnimationFrame(frame); el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave) }
  }, [max])
  return <As ref={ref} className={cx('tilt', className)} style={{ '--aura': aura, ...style }} {...rest}>{children}<span className="shine" aria-hidden /></As>
}

/** Leans towards the pointer when it comes near. */
export function Magnet({ children, pull = 0.28, className }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    if (calm() || !media('(hover: hover) and (pointer: fine)')) return
    const move = (e) => { const r = el.getBoundingClientRect(); el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * pull}px, ${(e.clientY - r.top - r.height / 2) * pull}px)` }
    const leave = () => { el.style.transform = '' }
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', leave)
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave) }
  }, [pull])
  return <span ref={ref} className={cx('inline-block transition-transform duration-300 ease-out', className)}>{children}</span>
}

/** Counts up to the number inside a text such as "1,200+" once it is on screen. */
export function Counter({ value }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current, m = String(value).match(/^(\D*)([\d,]*\.?\d+)(.*)$/s)
    if (!m || calm()) return
    const end = Number(m[2].replaceAll(',', '')), places = (m[2].split('.')[1] || '').length, comma = m[2].includes(',')
    let frame
    const stop = onView(el, () => {
      const t0 = performance.now()
      const step = (now) => { const k = Math.min(1, (now - t0) / 1600), v = end * (1 - (1 - k) ** 4); el.textContent = m[1] + v.toLocaleString('en-IN', { useGrouping: comma, minimumFractionDigits: places, maximumFractionDigits: places }) + m[3]; if (k < 1) frame = requestAnimationFrame(step); else el.textContent = value }
      frame = requestAnimationFrame(step)
    })
    return () => { stop(); cancelAnimationFrame(frame) }
  }, [value])
  return <span ref={ref}>{value}</span>
}
