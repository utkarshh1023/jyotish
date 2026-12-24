import { useEffect, useRef, useState } from 'react'
import { useApp } from '../../lib/app'
import Jewel from '../../ui/Jewel'
import { Button, cx } from '../../ui/kit'
import { Rise } from '../../ui/motion'

const row = (label, value) => <div className="border-b border-line pb-2"><p className="text-[.95rem] text-haze">{label}</p><p className="text-lg">{value}</p></div>

/** Four sheets of glass, one per step, that turn over in depth as you read. Pictures only, so they are hidden from screen readers. */
function Stage({ at }) {
  const { t } = useApp()
  const sheets = [
    <div key="a" className="space-y-4"><p className="font-display text-2xl">{t('Birth details', 'जन्म विवरण')}</p>{row(t('Date', 'तिथि'), '15 / 08 / 1990')}{row(t('Time', 'समय'), '10:30')}{row(t('Place', 'स्थान'), t('Varanasi, India', 'वाराणसी, भारत'))}</div>,
    <Jewel key="b" name="kundli" sizes="320px" className="w-full scale-115" />,
    <div key="c" className="space-y-5"><p className="font-display text-2xl">{t('Vimshottari dasha', 'विंशोत्तरी दशा')}</p>{[['#8f9bd8', 78], ['#8fd3ae', 58], ['#b99a86', 24], ['#f3c9da', 92]].map(([c, w], i) => <div key={c} className="h-5 overflow-hidden rounded-full bg-dusk"><div className="h-full rounded-full transition-[width] duration-1000" style={{ width: at >= 2 ? `${w}%` : 0, background: c, transitionDelay: `${i * 130}ms` }} /></div>)}<div className="rounded-xl border border-line p-4 text-haze">{t('Each bar is a period. Open one to see the periods inside it.', 'हर पट्टी एक दशा है। खोलें और अंतर्दशा देखें।')}</div></div>,
    <div key="d" className="space-y-4"><p className="font-display text-2xl">{t('Choose a time', 'समय चुनें')}</p><div className="grid grid-cols-3 gap-2">{['10:00', '10:30', '11:00', '12:30', '16:00', '17:30'].map((x, i) => <span key={x} className={cx('rounded-full border py-2 text-center', i === 2 ? 'border-violet bg-violet text-white' : 'border-line')}>{x}</span>)}</div><div className="ml-auto w-4/5 rounded-2xl rounded-br-sm bg-violet px-4 py-3 text-white">{t('Should I change jobs this year?', 'क्या इस वर्ष नौकरी बदलूँ?')}</div><div className="w-4/5 rounded-2xl rounded-bl-sm bg-dusk px-4 py-3">{t('Let us look at your tenth house together.', 'आइए दशम भाव साथ में देखते हैं।')}</div></div>,
  ]
  return (
    <div className="relative mx-auto aspect-square w-[25rem] lg:w-[29rem] [perspective:1300px] max-lg:[zoom:.66]" aria-hidden>
      <div className="absolute inset-6 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-violet)_55%,transparent),transparent_68%)] blur-2xl" />
      {sheets.map((s, i) => { const d = i - at; return <div key={i} className="glass absolute inset-0 m-auto flex h-[88%] w-[88%] flex-col justify-center p-9 transition-all duration-700 ease-(--ease-out) lg:p-9" style={{ transform: d < 0 ? `translate3d(-${46 + d * -8}%, -10%, 140px) rotateY(46deg) rotateZ(-6deg)` : `translate3d(${d * 11}%, ${d * -7}%, ${d * -150}px) rotateY(-14deg) rotateX(5deg)`, opacity: d < 0 ? 0 : 1 - d * 0.27, zIndex: 10 - i }}><div className="transition-opacity duration-500" style={{ opacity: d === 0 ? 1 : 0 }}>{s}</div></div> })}
    </div>
  )
}

export default function Journey({ title, steps }) {
  const { t } = useApp()
  const [at, setAt] = useState(0)
  const root = useRef()
  useEffect(() => {
    const steps = [...root.current.querySelectorAll('[data-step]')]
    // Worked out from positions rather than from who crossed the line, so a fast jump cannot leave an old step showing.
    const io = new IntersectionObserver(() => setAt(Math.max(0, steps.findLastIndex((x) => x.getBoundingClientRect().top < window.innerHeight * 0.55))), { rootMargin: '-45% 0px -45% 0px' })
    steps.forEach((x) => io.observe(x))
    return () => io.disconnect()
  }, [steps.length])
  return (
    <section className="py-24 md:py-32"><div className="wrap">
      <Rise text={title} className="max-w-3xl" />
      <div className="mt-6 grid gap-x-20 lg:grid-cols-2">
        <div className="sticky top-20 z-10 self-start pt-4 pb-6 max-lg:mx-auto max-lg:mb-52 lg:order-2 lg:top-[calc(50vh-13rem)]"><Stage at={Math.min(at, 3)} /></div>
        <ol ref={root} className="relative max-lg:-mt-52">
          <span className="absolute top-0 bottom-0 left-6 w-px bg-line max-lg:hidden" aria-hidden><span className="block w-px bg-gold transition-[height] duration-700" style={{ height: `${((at + 0.5) / steps.length) * 100}%` }} /></span>
          {steps.map((s, i) => <li key={i} data-step={i} className={cx('flex min-h-[46svh] flex-col justify-end pb-6 transition-opacity duration-500 lg:min-h-[62svh] lg:justify-center lg:pb-0 lg:pl-20', at !== i && 'opacity-70', at > i && 'max-lg:opacity-0')}>
            <span className={cx('grid size-12 place-items-center rounded-full border font-display text-xl transition-colors duration-500 lg:absolute lg:left-0', at >= i ? 'border-gold bg-night text-gold' : 'border-line bg-night text-haze')}>{i + 1}</span>
            <h3 className="mt-4 !text-3xl lg:mt-0 lg:!text-4xl">{s.title}</h3><p className="mt-3 max-w-md text-lg text-haze">{s.text}</p></li>)}
        </ol>
      </div>
      <Button to="/kundli" className="mt-10">{t('Start with your birth details', 'जन्म विवरण से शुरू करें')}</Button>
    </div></section>
  )
}
