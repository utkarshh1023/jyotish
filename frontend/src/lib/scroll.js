import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'

gsap.registerPlugin(ScrollTrigger)
ScrollTrigger.config({ ignoreMobileResize: true })
export { gsap, ScrollTrigger }

// Sections that arrive late change the page's length, and every scroll position is measured from it.
let wait
new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(() => ScrollTrigger.refresh(), 250) }).observe(document.getElementById('root'))

let lenis
/** Eased wheel scrolling on desktop. Touch screens keep their own scrolling, which is already smooth and never lags the finger. */
export function startSmooth() {
  lenis = new Lenis({ lerp: 0.11, allowNestedScroll: true })
  const tick = (t) => lenis.raf(t * 1000)
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add(tick)
  const top = () => lenis.scrollTo(0, { immediate: true, force: true }) // a new page starts at its top even while the wheel is still easing
  window.addEventListener('page-top', top)
  gsap.ticker.lagSmoothing(0)
  return () => { window.removeEventListener('page-top', top); gsap.ticker.remove(tick); lenis.destroy(); lenis = null }
}
