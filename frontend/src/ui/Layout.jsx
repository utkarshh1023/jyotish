import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { Menu, Moon, Sun, X } from 'lucide-react'
import { useApp } from '../lib/app'
import { message, post } from '../lib/api'
import { HI } from '../lib/home'
import { useServices } from '../lib/data'
import { Button, Input, cx } from './kit'
import { calm, desktop } from './motion'

const MobileMenu = lazy(() => import('./MobileMenu'))

export function Logo({ className }) {
  const { site } = useApp()
  return (
    <Link to="/" className={cx('flex items-center gap-2 font-display text-xl max-[350px]:text-base sm:gap-3 sm:text-[1.7rem]', className)}>
      {site.logoUrl ? <img src={site.logoUrl} alt="" className="h-9" /> : <svg viewBox="0 0 32 32" className="size-8 text-gold" aria-hidden><path d="M16 3 29 16 16 29 3 16Z M9.500 9.500 22.500 22.500 M22.500 9.500 9.500 22.500" fill="none" stroke="currentColor" strokeWidth="1.400" /></svg>}
      {site.brand}
    </Link>
  )
}

export function ThemeButton() {
  const { theme, toggleTheme, t } = useApp()
  const light = theme === 'light', label = light ? t('Use dark theme', 'डार्क थीम') : t('Use light theme', 'लाइट थीम'), Icon = light ? Moon : Sun
  return <button type="button" onClick={toggleTheme} aria-label={label} title={label} className="grid size-11 shrink-0 place-items-center rounded hover:text-gold"><Icon className="size-5" aria-hidden /></button>
}

function Newsletter() {
  const { homepage, t, lang } = useApp()
  const c = homepage.copy?.newsletter || {}, [email, setEmail] = useState('')
  const m = useMutation({ mutationFn: () => post('/public/newsletter', { email, language: lang }) })
  if (!c.title) return null
  return (
    <div className="wrap grid items-end gap-8 border-b border-line py-14 md:grid-cols-2">
      <div><h2>{t(c.title, HI[c.title])}</h2><p className="mt-3 text-haze">{t(c.text, HI[c.text])}</p></div>
      {m.isSuccess ? <p role="status" className="text-xl">{t('You are on the list.', 'आप सूची में जुड़ गए हैं।')}</p> : <form onSubmit={(e) => { e.preventDefault(); m.mutate() }}><div className="flex items-end gap-3"><Input className="flex-1" label={t('Email for the newsletter', 'न्यूज़लेटर के लिए ईमेल')} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /><Button type="submit" busy={m.isPending} className="!min-h-12">{t('Subscribe', 'जुड़ें')}</Button></div>{m.isError && <p role="alert" className="mt-2 text-rose">{message(m.error)}</p>}<p className="mt-2 text-[.95rem] text-haze">{t('Write to us at any time to be taken off the list.', 'सूची से हटने के लिए हमें कभी भी लिखें।')}</p></form>}
    </div>
  )
}

export default function Layout({ children }) {
  const { t, lang, setLang, user, site, homepage } = useApp()
  const { pathname } = useLocation()
  const [openAt, setOpenAt] = useState(null) // the path the menu was opened on, so following a link closes it
  const open = openAt === pathname
  const [top, setTop] = useState(true), services = useServices()
  useEffect(() => {
    const on = () => setTop(window.scrollY < 24)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  useEffect(() => {
    if (calm() || !desktop()) return
    let stop, gone
    const id = setTimeout(() => import('../lib/scroll').then((m) => { if (!gone) stop = m.startSmooth() }), 600)
    return () => { gone = true; clearTimeout(id); stop?.() }
  }, [])
  const nav = [['/kundli', t('Kundli', 'कुंडली')], ['/ai-astrology', t('AI astrology', 'AI ज्योतिष')], ['/compatibility', t('Compatibility', 'गुण मिलान')], ['/services', t('Consultations', 'परामर्श')], ['/articles', t('Learn', 'ज्ञान')]]
  const more = [
    [t('Your chart', 'आपकी कुंडली'), [['/kundli', t('Kundli generator', 'कुंडली बनाएँ')], ['/dasha', t('Dasha analysis', 'दशा विश्लेषण')], ['/nakshatras', t('Nakshatras', 'नक्षत्र')], ['/planets', t('Navagraha', 'नवग्रह')], ['/compatibility', t('Marriage compatibility', 'विवाह मिलान')]]],
    ...(services.data?.length ? [[t('Consultations', 'परामर्श'), services.data.slice(0, 6).map((x) => [`/services/${x.slug}`, x.title])]] : []),
    [t('Guidance', 'मार्गदर्शन'), [['/career-astrology', t('Career', 'करियर')], ['/education-astrology', t('Education', 'शिक्षा')], ['/finance-astrology', t('Finance', 'धन')], ['/astrologers', t('Our astrologers', 'हमारे ज्योतिषी')], ['/pricing', t('Pricing', 'शुल्क')], ['/courses', t('Courses', 'पाठ्यक्रम')]]],
    [t('Company', 'हमारे बारे में'), [['/about', t('About', 'परिचय')], ['/contact', t('Contact', 'संपर्क')], ['/faq', t('Questions', 'प्रश्न')], ['/privacy', t('Privacy policy', 'गोपनीयता')], ['/terms', t('Terms', 'शर्तें')], ['/admin/login', t('Admin login', 'एडमिन लॉगिन')]]],
  ]
  const account = user ? ['/dashboard', t('My account', 'मेरा खाता')] : ['/login', t('Sign in', 'साइन इन')]
  const social = Object.entries(site.social || {}).filter(([, v]) => /^https:\/\//.test(v))
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-gold focus:p-3 focus:text-night">{t('Skip to content', 'मुख्य सामग्री')}</a>
      {homepage.banner?.enabled && homepage.banner.text && <div className="bg-gold px-4 py-2 text-center font-medium text-night">{homepage.banner.link ? <a href={homepage.banner.link} className="underline">{homepage.banner.text}</a> : homepage.banner.text}</div>}
      <header className={cx('sticky top-0 z-40 border-b transition-[background-color,border-color] duration-300', top && !open ? 'border-transparent' : 'border-line bg-night/80 backdrop-blur-xl')}>
        <div className="wrap flex h-18 items-center gap-2 lg:gap-5 xl:gap-8">
          <Logo />
          <nav className="ml-auto hidden items-center gap-4 whitespace-nowrap lg:flex xl:gap-7" aria-label={t('Main', 'मुख्य')}>
            {nav.map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => cx('relative py-2 after:absolute after:inset-x-0 after:bottom-0.5 after:h-px after:origin-left after:bg-gold after:transition-transform after:duration-300 hover:after:scale-x-100', isActive ? 'after:scale-x-100' : 'after:scale-x-0')}>{label}</NavLink>)}
          </nav>
          <div className="ml-auto flex items-center sm:gap-2 lg:ml-0">
            <ThemeButton />
            <button type="button" style={{ fontFamily: lang === 'hi' ? undefined : 'system-ui, sans-serif' }} lang={lang === 'hi' ? 'en' : 'hi'} onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')} className="min-h-11 rounded px-2 hover:text-gold sm:px-3">{lang === 'hi' ? 'English' : 'हिंदी'}</button>
            {!user && <Link to="/admin/login" className="hidden px-2 py-2 hover:text-gold md:block lg:max-xl:hidden">{t('Admin', 'एडमिन')}</Link>}
            <Button kind="line" size="sm" to={account[0]} className="hidden shrink-0 whitespace-nowrap sm:inline-flex">{account[1]}</Button>
            <button type="button" className="grid size-11 place-items-center lg:hidden" aria-expanded={open} aria-controls="menu" aria-label={t('Menu', 'मेन्यू')} onClick={() => setOpenAt(open ? null : pathname)}>{open ? <X /> : <Menu />}</button>
          </div>
        </div>
        <Suspense fallback={null}>{open && <MobileMenu label={t('Menu', 'मेन्यू')} main={nav} more={[account, ...(user ? [] : [['/admin/login', t('Admin login', 'एडमिन लॉगिन')]]), ...more.find((x) => x[1][0][0] === '/career-astrology')[1], ...more.at(-1)[1].slice(0, 5)]} />}</Suspense>
      </header>
      <main id="main" className="flex-1">{children}</main>
      <footer className="relative overflow-hidden border-t border-line bg-ink">
        <Newsletter />
        <div className="wrap grid grid-cols-2 gap-x-6 gap-y-10 py-16 lg:grid-flow-col lg:grid-cols-[1.500fr] lg:auto-cols-fr">
          <div className="max-lg:col-span-2">
            <Logo />
            <p className="mt-4 max-w-xs text-haze">{homepage.footerText || t('Vedic charts calculated with care, explained in plain language.', 'सावधानी से गणित कुंडली, सरल भाषा में व्याख्या।')}</p>
            {social.length > 0 && <p className="mt-4 flex gap-4">{social.map(([k, v]) => <a key={k} href={v} className="link capitalize" rel="noreferrer" target="_blank">{k}</a>)}</p>}
          </div>
          {more.map(([title, links]) => <nav key={title} aria-label={title}><h2 className="font-sans !text-lg !font-semibold tracking-normal">{title}</h2><ul className="mt-3 space-y-2">{links.map(([to, label]) => <li key={to}><Link to={to} className="text-haze hover:text-gold">{label}</Link></li>)}</ul></nav>)}
        </div>
        <p className="pointer-events-none -mb-[.16em] text-center font-display text-[min(14.500vw,13rem)] leading-none whitespace-nowrap text-moon/6 select-none before:content-[attr(data-brand)]" data-brand={site.brand} aria-hidden />
        <div className="wrap relative border-t border-line py-6 text-haze">
          <p>{t('Astrology is a tradition of belief and reflection. Nothing here replaces medical, legal or financial advice.', 'ज्योतिष आस्था और चिंतन की परंपरा है। यह चिकित्सा, कानूनी या वित्तीय सलाह का विकल्प नहीं है।')}</p>
          <p className="mt-2">© {new Date().getFullYear()} {site.brand}. {t('Place data: GeoNames, CC BY 4.0.', 'स्थान डेटा: GeoNames, CC BY 4.0।')}</p>
        </div>
      </footer>
    </div>
  )
}
