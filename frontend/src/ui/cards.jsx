import { Link } from 'react-router-dom'
import { useApp } from '../lib/app'
import { day, rupees } from '../lib/format'
import Jewel, { Still, artFor, stoneOf } from './Jewel'
import { Button, cx } from './kit'
import { Tilt } from './motion'

export function ServiceCard({ s, as: H = 'h3' }) {
  const { t } = useApp()
  const own = /^(\/api\/|https:)/.test(s.imageUrl || ''), stone = stoneOf(s)
  return (
    <Tilt as="article" max={6} aura={stone.glow} className="group h-full rounded-[1.6rem]">
      <div className="case relative flex h-full min-h-[34rem] flex-col overflow-hidden rounded-[1.6rem] border border-line shadow-(--lift)" style={{ '--glow': stone.glow }}>
        <div className={cx('relative grid h-[17rem] place-items-center', own && 'overflow-hidden')}>
          {own ? <img src={s.imageUrl} alt="" loading="lazy" draggable="false" className="absolute inset-0 size-full object-cover" /> : <Jewel name={stone.art} sizes="280px" className="w-[17.500rem] translate-y-3 transition-transform duration-700 ease-(--ease-out) group-hover:scale-106" />}
        </div>
        <div className="flex flex-1 flex-col p-7">
          <H className="!text-[1.75rem]"><Link to={`/services/${s.slug}`} draggable="false" className="hover:text-gold">{s.title}</Link></H>
          <p className="mt-3 flex-1 text-haze">{s.description}</p>
          <div className="mt-6 flex items-end justify-between gap-4"><p>{s.discountPercent > 0 && <s className="block text-haze">{rupees(s.listPrice)}</s>}<span className="font-display text-3xl">{rupees(s.price)}</span><span className="block text-haze">{s.deliveryType === 'REPORT' ? t('Written report', 'लिखित रिपोर्ट') : `${s.duration} ${t('minutes', 'मिनट')}`}</span></p><Button to={`/booking/${s.id}`} draggable="false" aria-label={`${t('Book now', 'अभी बुक करें')}: ${s.title}`}>{t('Book now', 'अभी बुक करें')}</Button></div>
        </div>
      </div>
    </Tilt>
  )
}
export function ArticleCard({ a, big, as: H = 'h3' }) {
  const { t, lang } = useApp()
  return (
    <article className="group flex h-full flex-col">
      <Link to={`/articles/${a.slug}`} draggable="false" tabIndex={-1} aria-hidden className={cx('relative block overflow-hidden rounded-[1.4rem] border border-line', big ? 'aspect-[16/9]' : 'aspect-[4/3]')}>
        {a.coverUrl ? <img src={big ? a.coverUrl : `${a.coverUrl}?size=small`} alt="" loading="lazy" draggable="false" className="size-full object-cover transition-transform duration-700 group-hover:scale-105" /> : <Still of={artFor(a)} />}
      </Link>
      <p className="mt-5 text-haze">{[a.category, `${a.readMinutes} ${t('min read', 'मिनट')}`].filter(Boolean).join(', ')}</p>
      <H className={cx('mt-1', big ? '!text-[clamp(1.9rem,3.4vw,3rem)]' : '!text-2xl')}><Link className="bg-[linear-gradient(currentColor,currentColor)] bg-[length:0_1px] bg-[0_100%] bg-no-repeat transition-[background-size] duration-500 group-hover:bg-[length:100%_1px]" to={`/articles/${a.slug}`} draggable="false">{a.title}</Link></H>
      <p className="mt-2 line-clamp-3 text-haze">{a.excerpt}</p><p className="mt-auto pt-3 text-[.95rem] text-haze">{day(a.publishedAt, lang)}</p>
    </article>
  )
}
