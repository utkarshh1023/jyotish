import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { useApp } from '../../lib/app'
import Jewel from '../../ui/Jewel'
import { cx } from '../../ui/kit'
import { Lift, Rise, Tilt, calm, desktop } from '../../ui/motion'
import Slider from '../../ui/Slider'

const CARDS = [
  ['kundli', '/ai-astrology', '#3a4fd0', 'Kundli Analysis', 'Ask the AI about your own chart and get an answer built on its placements.', 'कुंडली विश्लेषण', 'अपनी कुंडली पर AI से प्रश्न पूछें, उत्तर आपकी ग्रह स्थिति से।'],
  ['birth', '/kundli', '#c23a6a', 'Birth Chart', 'The sky at your first breath, in North, South or East Indian style.', 'जन्म कुंडली', 'आपके जन्म का आकाश, उत्तर, दक्षिण या पूर्व शैली में।'],
  ['nakshatra', '/nakshatras', '#a78bfa', 'Nakshatra Analysis', 'Twenty-seven stars on the Moon’s road. One of them is yours.', 'नक्षत्र विश्लेषण', 'चंद्र पथ के सत्ताईस नक्षत्र। उनमें से एक आपका है।'],
  ['dasha', '/dasha', '#7fb2ff', 'Dasha Analysis', 'Which graha runs your present years, and when the next one takes over.', 'दशा विश्लेषण', 'अभी किस ग्रह की दशा है और अगली कब शुरू होगी।'],
  ['planets', '/planets', '#ff8a3c', 'Planetary Positions', 'Where all nine grahas stand today, sign, degree and star.', 'ग्रह स्थिति', 'आज नौ ग्रह कहाँ हैं: राशि, अंश और नक्षत्र।'],
  ['varga', '/kundli', '#8f9bd8', 'Varga Charts', 'The chart divided finer: navamsa for marriage, dashamsa for work.', 'वर्ग कुंडली', 'सूक्ष्म कुंडली: विवाह के लिए नवमांश, कर्म के लिए दशमांश।'],
  ['career', '/career-astrology', '#3a5af0', 'Career Astrology', 'The tenth house, its lord, and the kind of work that suits you.', 'करियर ज्योतिष', 'दशम भाव, दशमेश और आपके अनुकूल कार्य।'],
  ['marriage', '/compatibility', '#ff8f9f', 'Marriage Compatibility', 'Two Moons compared across eight kootas and thirty-six points.', 'विवाह मिलान', 'दो चंद्र, आठ कूट, छत्तीस गुण।'],
]

function Card({ c: [art, to, aura, en, text, hi, textHi] }) {
  const { t } = useApp()
  return (
    <Tilt aura={aura} className="group h-full rounded-[1.8rem]">
      <Link to={to} draggable="false" className="case relative flex h-full flex-col overflow-hidden rounded-[1.8rem] border border-line shadow-(--lift)" style={{ '--glow': aura }}>
        <Jewel name={art} sizes="(min-width: 64rem) 400px, 82vw" className="mx-auto mt-2 w-[92%] lg:-mb-6 transition-transform duration-700 ease-(--ease-out) group-hover:-translate-y-2 group-hover:scale-104 lg:w-[min(92%,42svh)]" />
        <span className="mt-auto p-8 pt-0"><h3 className="flex items-start justify-between gap-3 !text-[2rem]">{t(en, hi)}<ArrowUpRight className="mt-1.5 size-6 shrink-0 text-gold transition-transform duration-300 group-hover:translate-x-1 group-hover:-translate-y-1" aria-hidden /></h3><p className="mt-2 text-lg text-haze">{t(text, textHi)}</p></span>
      </Link>
    </Tilt>
  )
}

/** On a desktop the row travels sideways as the page scrolls. On touch screens it is an ordinary carousel. */
export default function Explore({ title, text }) {
  const { t } = useApp()
  const [wide] = useState(() => desktop() && !calm() && window.innerHeight > 620)
  const root = useRef(), row = useRef()
  useEffect(() => {
    if (!wide) return
    let trigger, off
    import('../../lib/scroll').then(({ gsap, ScrollTrigger }) => {
      if (off) return
      const way = () => row.current.scrollWidth - row.current.parentElement.clientWidth
      const size = () => { root.current.style.height = `${window.innerHeight + way()}px` }
      size()
      ScrollTrigger.addEventListener('refreshInit', size)
      const tween = gsap.fromTo(row.current, { x: 0 }, { x: () => -way(), ease: 'none', scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom bottom', scrub: 0.6, invalidateOnRefresh: true } })
      trigger = () => { ScrollTrigger.removeEventListener('refreshInit', size); tween.scrollTrigger.kill(); tween.kill() }
    })
    return () => { off = true; trigger?.() }
  }, [wide])
  const head = <div className="wrap flex flex-wrap items-end justify-between gap-x-10 gap-y-3"><Rise text={title} />{text && <p className="max-w-sm text-lg text-haze">{text}</p>}</div>
  if (!wide) return <section className="overflow-hidden py-20 md:py-28">{head}<div className="wrap mt-10"><Slider label={title} items={CARDS} keyOf={(c) => c[0]} render={(c) => <Card c={c} />} width="min(22rem, 84vw)" /></div></section>
  return (
    <section ref={root} className="relative" onFocus={(e) => { // keyboard users: bring a focused card into view by moving the page
      const card = e.target.closest('[data-card]'); if (!card || !e.target.matches(':focus-visible')) return
      const i = Number(card.dataset.card), span = root.current.offsetHeight - window.innerHeight
      window.scrollTo({ top: root.current.offsetTop + (span * i) / (CARDS.length - 1) })
    }}>
      <div className="sticky top-0 flex h-svh flex-col justify-center overflow-clip pt-18">
        {head}
        <div className="mt-[5svh]"><div ref={row} className={cx('flex w-max gap-6 px-[max(1.25rem,calc((100vw-80rem)/2))] pb-6')} aria-label={t('Subjects', 'विषय')}>{CARDS.map((c, i) => <Lift key={c[0]} i={i} data-card={i} className="w-[26rem] shrink-0"><Card c={c} /></Lift>)}</div></div>
      </div>
    </section>
  )
}
