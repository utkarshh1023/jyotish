import { NavLink } from 'react-router-dom'
import { LazyMotion, domAnimation, m, useReducedMotion } from 'framer-motion'

/** Full-screen menu on phones and tablets. */
export default function MobileMenu({ label, main, more }) {
  const calm = useReducedMotion()
  return (
    <LazyMotion features={domAnimation}>
      <m.nav id="menu" aria-label={label} className="fixed inset-x-0 top-18 h-[calc(100dvh-4.5rem)] overflow-y-auto overscroll-contain bg-night px-5 pb-12 lg:hidden" initial={calm ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
        <ul>{main.map(([to, text], i) => <m.li key={to} initial={calm ? false : { opacity: 0, x: 34 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 + i * 0.05, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}><NavLink to={to} className="block border-b border-line py-4 font-display text-3xl">{text}</NavLink></m.li>)}</ul>
        <ul className="mt-6 grid grid-cols-2 gap-x-6">{more.map(([to, text]) => <li key={to + text}><NavLink to={to} className="block py-2.5 text-lg text-haze">{text}</NavLink></li>)}</ul>
      </m.nav>
    </LazyMotion>
  )
}
