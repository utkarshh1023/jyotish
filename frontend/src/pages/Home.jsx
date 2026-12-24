import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useApp, useSeo } from '../lib/app'
import { onView } from '../ui/motion'
import Hero from './home/Hero'

const Sections = lazy(() => import('./home/Sections'))

export default function Home() {
  const { homepage, site } = useApp()
  const mark = useRef(), [near, setNear] = useState(false)
  useSeo({ jsonLd: { '@context': 'https://schema.org', '@type': 'Organization', name: site.brand, url: typeof location === 'undefined' ? '' : location.origin, ...(site.email && { email: site.email }) } })
  // The opening scene is several screens long, so what follows is built once the reader sets off, or when the page has been quiet for a while.
  useEffect(() => {
    const show = () => setNear(true), stop = onView(mark.current, show, '1200px 0px'), id = setTimeout(show, 4000)
    window.addEventListener('scroll', show, { once: true, passive: true })
    return () => { stop(); clearTimeout(id); window.removeEventListener('scroll', show) }
  }, [])
  const story = homepage.sections.find((s) => s.id === 'philosophy')?.enabled ? homepage.copy.philosophy.chapters.filter((c) => c.title) : []
  return <><Hero chapters={story} /><div ref={mark}><Suspense fallback={<div className="min-h-svh" />}>{near ? <Sections /> : <div className="min-h-svh" />}</Suspense></div></>
}
