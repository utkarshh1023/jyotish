import { lazy, Suspense, useState } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { BarChart3, Bell, Bot, CalendarDays, CreditCard, FileText, Globe2, Image, LayoutDashboard, LayoutTemplate, ListChecks, Menu, Newspaper, Orbit, PanelLeftClose, Percent, Search, Settings2, ShieldCheck, Sparkles, Users, UserStar } from 'lucide-react'
import { useApp, useSeo } from '../../lib/app'
import { Button, Loading, cx } from '../../ui/kit'
import { Logo, ThemeButton } from '../../ui/Layout'
import Security from '../account/Security'

const from = (load, key) => lazy(() => load().then((m) => ({ default: m[key] })))
const ops = () => import('./Operations'), cms = () => import('./Content'), sys = () => import('./System')
const Overview = lazy(() => import('./Overview')), Homepage = lazy(() => import('./Homepage'))
const P = { Bookings: from(ops, 'Bookings'), Payments: from(ops, 'Payments'), Customers: from(ops, 'Customers'), Astrologers: from(ops, 'Astrologers'), Services: from(ops, 'Services'), Coupons: from(ops, 'Coupons'), Items: from(cms, 'Items'), Media: from(cms, 'Media'), Seo: from(cms, 'Seo'), Ai: from(sys, 'Ai'), Astrology: from(sys, 'Astrology'), Notifications: from(sys, 'Notifications'), Reports: from(sys, 'Reports'), Audit: from(sys, 'Audit'), SiteSettings: from(sys, 'SiteSettings') }

const GROUPS = [
  ['', [['', 'Overview', LayoutDashboard]]],
  ['Website', [['website', 'Home page', LayoutTemplate], ['pages', 'Pages', FileText], ['articles', 'Articles', Newspaper], ['media', 'Media library', Image], ['seo', 'SEO', Search]]],
  ['Business', [['services', 'Services', Sparkles], ['bookings', 'Bookings', CalendarDays], ['payments', 'Payments', CreditCard], ['coupons', 'Coupons', Percent], ['astrologers', 'Astrologers', UserStar]]],
  ['People', [['customers', 'Customers', Users], ['notifications', 'Notifications', Bell]]],
  ['Astrology', [['ai', 'AI control centre', Bot], ['astrology', 'Astrology engine', Orbit]]],
  ['System', [['reports', 'Reports', BarChart3], ['audit', 'Audit log', ListChecks], ['settings', 'Settings', Settings2], ['security', 'Admin security', ShieldCheck]]],
]
const read = (k) => { try { return localStorage.getItem(k) === '1' } catch { return false } }
const write = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0') } catch { /* private mode */ } }

export default function Admin() {
  const { signOut, user } = useApp()
  const { pathname } = useLocation()
  const [slim, setSlim] = useState(() => read('admin-slim')), [open, setOpen] = useState(false)
  useSeo({ title: 'Admin', noindex: true })
  return (
    <div className={cx('admin min-h-dvh lg:grid', slim ? 'lg:grid-cols-[4.5rem_minmax(0,1fr)]' : 'lg:grid-cols-[16.500rem_minmax(0,1fr)]')}>
      <aside className={cx('z-30 flex-col border-r border-line bg-ink lg:bg-ink/60 lg:sticky lg:top-0 lg:flex lg:h-dvh', open ? 'fixed inset-0 flex' : 'hidden')}>
        <div className="flex h-16 items-center justify-between overflow-hidden px-4"><Logo className={cx('!text-xl', slim && 'lg:w-8 lg:overflow-hidden')} /><button type="button" className="p-2 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><PanelLeftClose /></button></div>
        <nav className="flex-1 overflow-y-auto px-2 pb-4" aria-label="Admin">{GROUPS.map(([group, items]) => <div key={group} className="mt-5 first:mt-1">{group && <p className={cx('mb-1 px-3 text-[.9rem] text-haze', slim && 'lg:sr-only')}>{group}</p>}{items.map(([to, label, Icon]) => <NavLink key={to} end={!to} to={`/admin${to && `/${to}`}`} title={label} onClick={() => setOpen(false)} className={({ isActive }) => cx('flex min-h-11 items-center gap-3 rounded-xl px-3 transition-colors', isActive ? 'bg-violet font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/.25)]' : 'text-moon/80 hover:bg-violet/15 hover:text-moon')}><Icon className="size-5 shrink-0" aria-hidden /><span className={cx(slim && 'lg:sr-only')}>{label}</span></NavLink>)}</div>)}</nav>
        <button type="button" className="hidden border-t border-line p-4 text-left text-haze lg:block" onClick={() => { setSlim(!slim); write('admin-slim', !slim) }} aria-label={slim ? 'Expand menu' : 'Collapse menu'}><PanelLeftClose className={cx('size-5', slim && 'rotate-180')} /></button>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-night/80 px-5 backdrop-blur-xl"><button type="button" className="p-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu /></button><span className="ml-auto hidden text-haze sm:block">{user.email}</span><ThemeButton /><Button size="sm" kind="line" to="/"><Globe2 className="size-4" />View site</Button><Button size="sm" kind="line" onClick={signOut}>Sign out</Button></header>
        <main className="page mx-auto max-w-[96rem] p-5 lg:p-10" key={pathname}><Suspense fallback={<Loading />}><Routes>
          <Route index element={<Overview />} /><Route path="dashboard" element={<Overview />} />
          <Route path="website" element={<Homepage />} /><Route path="pages" element={<P.Items type="pages" />} /><Route path="articles" element={<P.Items type="articles" />} />
          <Route path="services" element={<P.Services />} /><Route path="customers" element={<P.Customers />} /><Route path="bookings" element={<P.Bookings />} /><Route path="payments" element={<P.Payments />} /><Route path="astrologers" element={<P.Astrologers />} />
          <Route path="ai" element={<P.Ai />} /><Route path="astrology" element={<P.Astrology />} /><Route path="media" element={<P.Media />} /><Route path="coupons" element={<P.Coupons />} /><Route path="notifications" element={<P.Notifications />} /><Route path="seo" element={<P.Seo />} />
          <Route path="reports" element={<P.Reports />} /><Route path="audit" element={<P.Audit />} /><Route path="settings" element={<P.SiteSettings />} /><Route path="security" element={<Security />} />
        </Routes></Suspense></main>
      </div>
    </div>
  )
}
