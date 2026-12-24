import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { get } from '../lib/api'
import { useApp, useSeo } from '../lib/app'
import { day } from '../lib/format'
import Jewel, { STONE, artFor } from '../ui/Jewel'
import { NAKSHATRAS, PLANETS, SIGNS, name } from '../lib/jyotish'
import { ArticleCard } from '../ui/cards'
import { Lift, Rise } from '../ui/motion'
import Explorer from './home/Explorer'
import { Button, Empty, Load, Loading, PageHead, cx } from '../ui/kit'
import { Html, Missing } from './Info'

const CHIP = 'min-h-11 rounded-full border border-line px-5 transition-colors hover:border-iris', ON = '!border-gold bg-gold/15 text-gold'

export function Articles() {
  const { t } = useApp()
  const [p, setP] = useSearchParams()
  const [text, setText] = useState(p.get('q') || '')
  const page = Number(p.get('page')) || 0, category = p.get('category') || '', tag = p.get('tag') || ''
  const q = useQuery({ queryKey: ['public', 'articles', p.toString()], queryFn: () => get('/public/articles', { q: p.get('q') || undefined, category: category || undefined, tag: tag || undefined, page, size: 9 }) })
  const go = (o) => { const n = new URLSearchParams(p); n.delete('page'); Object.entries(o).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k))); setP(n) }
  useSeo({ title: t('Astrology articles', 'ज्योतिष लेख'), canonical: page || p.get('q') || tag ? undefined : `${location.origin}/articles` })
  return (
    <>
      <PageHead art="nakshatra" title={t('Learn Jyotish, one idea at a time', 'ज्योतिष सीखें, एक-एक विचार')}>
        <form className="mt-3 flex max-w-lg gap-2" role="search" onSubmit={(e) => { e.preventDefault(); go({ q: text.trim() }) }}><input className="field" aria-label={t('Search articles', 'लेख खोजें')} placeholder={t('Search articles', 'लेख खोजें')} value={text} onChange={(e) => setText(e.target.value)} /><Button type="submit">{t('Search', 'खोजें')}</Button></form>
      </PageHead>
      <div className="wrap py-16"><Load q={q}>{(r) => <>
        {(r.categories.length > 1 || tag) && <div className="mb-10 flex flex-wrap items-center gap-2.5"><button type="button" className={cx(CHIP, !category && !tag && ON)} onClick={() => go({ category: '', tag: '' })}>{t('All', 'सभी')}</button>{r.categories.map((c) => <button key={c.name} type="button" className={cx(CHIP, category === c.name && ON)} onClick={() => go({ category: c.name })}>{c.name} ({c.total})</button>)}{tag && <span className="text-gold">#{tag}</span>}</div>}
        {!r.page.items.length ? <Empty title={t('No articles match', 'कोई लेख नहीं मिला')}>{t('Try fewer words.', 'कम शब्दों से खोजें।')}</Empty> : <div className="grid gap-x-10 gap-y-16 md:grid-cols-2 lg:grid-cols-3">{r.page.items.map((a, i) => <Lift key={a.id} i={i % 3} className={!page && !i && !p.toString() ? 'md:col-span-2' : ''}><ArticleCard as="h2" a={a} big={!page && !i && !p.toString()} /></Lift>)}</div>}
        {r.page.total > r.page.size && <nav className="mt-12 flex justify-between" aria-label={t('Pages', 'पृष्ठ')}><Button kind="line" disabled={!page} onClick={() => go({ page: page - 1 || '' })}>{t('Newer', 'नए')}</Button><Button kind="line" disabled={(page + 1) * r.page.size >= r.page.total} onClick={() => go({ page: page + 1 })}>{t('Older', 'पुराने')}</Button></nav>}
      </>}</Load></div>
    </>
  )
}

/** A thin line along the top that fills as the article is read. */
function Reading() {
  const ref = useRef()
  useEffect(() => {
    const on = () => { const d = document.documentElement; if (ref.current) ref.current.style.transform = `scaleX(${Math.min(1, window.scrollY / Math.max(1, d.scrollHeight - d.clientHeight))})` }
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return <div ref={ref} className="fixed inset-x-0 top-0 z-50 h-0.5 origin-left scale-x-0 bg-gold" aria-hidden />
}

export function Article() {
  const { slug } = useParams()
  const { t, lang, site } = useApp()
  const q = useQuery({ queryKey: ['public', 'article', slug], queryFn: () => get(`/public/articles/${slug}`) })
  const a = q.data
  useSeo({ title: a?.seoTitle || a?.title, description: a?.seoDescription || a?.excerpt, image: a?.ogImage || a?.coverUrl, canonical: a?.canonicalUrl, noindex: a?.noindex,
    jsonLd: a && { '@context': 'https://schema.org', '@graph': [{ '@type': 'Article', headline: a.title, datePublished: a.publishedAt, dateModified: a.updatedAt, author: { '@type': a.author ? 'Person' : 'Organization', name: a.author || site.brand }, ...(a.coverUrl && { image: new URL(a.coverUrl, location.origin).href }) }, { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Articles', item: `${location.origin}/articles` }, { '@type': 'ListItem', position: 2, name: a.title }] }] } })
  if (q.isPending) return <Loading />
  if (!a) return <Missing />
  return (
    <article>
      <Reading />
      <div className="relative -mt-18 overflow-hidden border-b border-line sky-page" style={{ '--glow': artFor(a)[0].glow }}>
      {!a.coverUrl && <div className="absolute top-1/2 right-[calc(max(0px,(100vw-80rem)/2)-3rem)] w-[25rem] -translate-y-1/2 max-xl:hidden" aria-hidden>{artFor(a).map((x, i) => <Jewel key={x.art} name={x.art} eager sizes="300px" className={cx('relative w-[19rem]', i && '-mt-20 ml-auto !w-[15rem]')} />)}</div>}
      <div className="wrap relative max-w-5xl pt-34 pb-14 xl:ml-[max(1.25rem,calc((100vw-80rem)/2))] xl:max-w-3xl">
      <Link to="/articles" className="link">{t('All articles', 'सभी लेख')}</Link>
      <Rise as="h1" text={a.title} className="mt-6" />
      {a.excerpt && <p className="mt-6 max-w-3xl text-xl text-moon/85">{a.excerpt}</p>}
      <p className="mt-6 text-haze">{[a.author, day(a.publishedAt, lang), `${a.readMinutes} ${t('min read', 'मिनट')}`].filter(Boolean).join(', ')}</p></div></div>
      <div className="wrap max-w-5xl pt-14 pb-20">
      {a.coverUrl && <img src={a.coverUrl} alt="" className="mb-14 max-h-[34rem] w-full rounded-[1.6rem] object-cover" />}
      <div><Html html={a.body} /></div>
      {a.tags && <p className="mt-8 flex flex-wrap gap-3">{a.tags.split(',').map((x) => x.trim()).filter(Boolean).map((x) => <Link key={x} className="link" to={`/articles?tag=${encodeURIComponent(x)}`}>#{x}</Link>)}</p>}
      {a.related.length > 0 && <aside className="mt-20 border-t border-line pt-12"><h2 className="!text-3xl">{t('Read next', 'आगे पढ़ें')}</h2><div className="mt-8 grid gap-10 md:grid-cols-3">{a.related.map((r) => <ArticleCard key={r.id} a={r} />)}</div></aside>}
    </div></article>
  )
}

export function Nakshatras() {
  const { t, lang } = useApp()
  useSeo({ title: t('The 27 nakshatras', '27 नक्षत्र') })
  return (
    <>
      <PageHead art="nakshatra" title={t('The 27 nakshatras', '27 नक्षत्र')}>{t('Each spans 13°20′ of the zodiac and is split into four padas of 3°20′.', 'प्रत्येक 13°20′ का है और 3°20′ के चार चरणों में बँटा है।')}</PageHead>
      <div className="wrap py-12"><Button to="/kundli" className="mb-8">{t('Find my nakshatra', 'मेरा नक्षत्र जानें')}</Button><ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{NAKSHATRAS.map((n, i) => {
        const start = (i * 40) / 3, sign = SIGNS[Math.floor(start / 30)], d = start % 30
        return <li key={n.en} id={i + 1} className="panel flex scroll-mt-28 gap-5 p-6 transition-colors target:!border-gold target:bg-dusk hover:border-iris/60"><span className="w-9 shrink-0 font-display text-3xl text-gold">{i + 1}</span><div><h2 className="!text-2xl">{name(n, lang)}</h2><p>{n.note}</p><p className="text-haze">{t('Begins at', 'आरंभ')} {name(sign, lang)} {Math.floor(d + 1e-9)}°{String(Math.round((d - Math.floor(d + 1e-9)) * 60)).padStart(2, '0')}′, {t('ruled by', 'स्वामी')} {name(PLANETS[n.lord], lang)}</p></div></li>
      })}</ol></div>
    </>
  )
}

export function Planets() {
  const { t, lang } = useApp()
  const q = useQuery({ queryKey: ['public', 'transits', 0], queryFn: () => get('/kundli/transits'), staleTime: 36e5 })
  useSeo({ title: t('Navagraha: the nine grahas', 'नवग्रह') })
  return (
    <>
      <PageHead art="planets" glow="#ff8a3c" title={t('Navagraha, and where they are today', 'नवग्रह और उनकी आज की स्थिति')} />
      <Explorer />
      <div className="wrap pb-20"><Load q={q}>{(l) => <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{l.map((p, i) => { const g = PLANETS[p.name]; return (
        <Lift as="article" i={i % 3} key={p.name} className="case relative overflow-hidden rounded-[1.6rem] border border-line p-7 shadow-(--lift)" style={{ '--glow': STONE[p.name][1] }}><Jewel name={STONE[p.name][0]} sizes="320px" className="mx-auto -mt-2 mb-2 w-72 max-w-full" /><h2 className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 !text-3xl">{name(g, lang)}<span className="font-sans text-base text-haze">{t(STONE[p.name][2], STONE[p.name][3])}</span></h2><p>{t(g.note, g.noteHi)}</p><p className="mt-2 text-lg text-gold">{name(SIGNS[p.sign], lang)} {Math.floor(p.degree)}°, {name(NAKSHATRAS[p.nakshatra], lang)}{p.retrograde && !['Rahu', 'Ketu'].includes(p.name) ? t(', retrograde', ', वक्री') : ''}</p></Lift>) })}</div>}</Load></div>
    </>
  )
}
