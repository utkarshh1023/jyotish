import { useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Swiper, SwiperSlide } from 'swiper/react'
import { A11y, EffectCoverflow, FreeMode, Keyboard, Mousewheel } from 'swiper/modules'
import 'swiper/css'
import 'swiper/css/free-mode'
import 'swiper/css/effect-coverflow'
import { useApp } from '../lib/app'
import { cx } from './kit'
import { calm } from './motion'

/**
 * Swiper, set up once: drag and touch with inertia, sideways wheel and trackpad, arrow keys, and a progress line.
 * A normal vertical wheel is never captured, so the page keeps scrolling. `depth` turns the neighbours away in 3D.
 */
export default function Slider({ items, render, keyOf = (x) => x.id, label, width = 'min(23rem, 84vw)', gap = 22, depth, className }) {
  const { t } = useApp()
  const [s, setS] = useState(null), [at, setAt] = useState({ p: 0, first: true, last: false, locked: false })
  const sync = (x) => setAt({ p: Math.min(1, Math.max(0, x.progress || 0)), first: x.isBeginning, last: x.isEnd, locked: x.isLocked })
  return (
    <div className={className} role="group" aria-roledescription={t('carousel', 'स्लाइडर')} aria-label={label}>
      <Swiper modules={[A11y, EffectCoverflow, FreeMode, Keyboard, Mousewheel]} slidesPerView="auto" spaceBetween={gap} grabCursor centeredSlides={!!depth} watchOverflow speed={calm() ? 0 : 650}
        effect={depth ? 'coverflow' : 'slide'} coverflowEffect={{ rotate: 26, stretch: 0, depth: 190, modifier: 1, slideShadows: false }}
        freeMode={{ enabled: !depth, momentumRatio: 0.7, sticky: true }} keyboard={{ enabled: true, onlyInViewport: true }} mousewheel={{ forceToAxis: true }}
        onSwiper={(x) => { setS(x); sync(x) }} onProgress={sync} onSlideChange={sync} onLock={sync} onUnlock={sync} style={{ overflow: 'visible' }}>
        {items.map((it, i) => <SwiperSlide key={keyOf(it)} style={{ width }}>{({ isActive }) => render(it, i, isActive)}</SwiperSlide>)}
      </Swiper>
      {!at.locked && items.length > 1 && <div className="mt-8 flex items-center gap-5">
        <div className="h-px flex-1 bg-line" aria-hidden><div className="h-0.5 -translate-y-px origin-left rounded bg-gold transition-transform duration-300" style={{ transform: `scaleX(${Math.max(1 / items.length, at.p)})` }} /></div>
        {[[ArrowLeft, 'slidePrev', at.first, t('Previous', 'पिछला')], [ArrowRight, 'slideNext', at.last, t('Next', 'अगला')]].map(([Icon, go, off, text]) => <button key={go} type="button" aria-label={text} disabled={off} onClick={() => s?.[go]()} className={cx('grid size-12 place-items-center rounded-full border border-line transition-colors hover:border-iris hover:bg-violet/20 disabled:opacity-35')}><Icon className="size-5" aria-hidden /></button>)}
      </div>}
    </div>
  )
}
