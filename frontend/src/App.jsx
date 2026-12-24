import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AREA, areaOf } from './lib/api'
import { ownerHere, useApp } from './lib/app'
import Layout from './ui/Layout'
import { Loading } from './ui/kit'
import Home from './pages/Home'

const from = (load, key) => lazy(() => load().then((m) => ({ default: m[key] })))
const kundli = () => import('./pages/Kundli'), shop = () => import('./pages/Shop'), info = () => import('./pages/Info'), learn = () => import('./pages/Learn'), auth = () => import('./pages/Auth'), account = () => import('./pages/account/Account')
const KundliPage = from(kundli, 'KundliPage'), Compatibility = from(kundli, 'Compatibility'), DashaPage = from(kundli, 'DashaPage')
const Services = from(shop, 'Services'), Pricing = from(shop, 'Pricing'), Booking = from(shop, 'Booking'), PaymentResult = from(shop, 'PaymentResult'), Astrologers = from(shop, 'Astrologers'), ServicePage = from(shop, 'ServicePage')
const About = from(info, 'About'), Contact = from(info, 'Contact'), Faq = from(info, 'Faq'), CmsPage = from(info, 'CmsPage'), Courses = from(info, 'Courses'), Missing = from(info, 'Missing'), Topic = from(info, 'Topic')
const Articles = from(learn, 'Articles'), Article = from(learn, 'Article'), Nakshatras = from(learn, 'Nakshatras'), Planets = from(learn, 'Planets')
const Login = from(auth, 'Login'), Register = from(auth, 'Register'), Forgot = from(auth, 'Forgot'), Reset = from(auth, 'Reset')
const Ai = lazy(() => import('./pages/Ai')), Admin = lazy(() => import('./pages/admin/Admin')), Account = from(account, 'Account')

/** Convenience only. The server checks every request again, whatever this component decides. */
function Need({ role }) {
  const { user } = useApp()
  const { pathname } = useLocation()
  if (user === undefined) return <Loading />
  if (!user) return <Navigate to={role ? '/admin/login' : '/login'} state={{ from: pathname }} replace />
  return <Outlet />
}

function Public() {
  const { pathname } = useLocation()
  const { site, siteReady } = useApp()
  if (siteReady && site.maintenance && !ownerHere()) return <main className="wrap grid min-h-dvh place-items-center text-center"><div><h1>{site.brand}</h1><p className="mt-4 text-lg text-haze">{site.maintenanceMessage || 'We are updating the site and will be back shortly.'}</p></div></main>
  return <Layout><Suspense fallback={<div className="min-h-dvh"><Loading /></div>}><div key={pathname.startsWith('/dashboard') ? 'dashboard' : pathname} className="page"><Outlet /></div></Suspense></Layout>
}

export default function App() {
  const { pathname, hash } = useLocation()
  useEffect(() => { if (!hash) { window.scrollTo(0, 0); window.dispatchEvent(new Event('page-top')) } }, [pathname, hash])
  const crossing = areaOf(pathname) !== AREA
  useEffect(() => { if (crossing) window.location.reload() }, [crossing])
  if (crossing) return <Loading />
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/admin/login" element={<Login admin />} />
        <Route element={<Need role="SUPER_ADMIN" />}><Route path="/admin/*" element={<Admin />} /></Route>
        <Route path="/login" element={<Login />} />
        <Route element={<Public />}>
          <Route index element={<Home />} />
          <Route path="kundli" element={<KundliPage />} />
          <Route path="compatibility" element={<Compatibility />} />
          <Route path="dasha" element={<DashaPage />} />
          <Route path="ai-astrology" element={<Ai />} />
          <Route path="services" element={<Services />} />
          <Route path="services/:slug" element={<ServicePage />} />
          <Route path="pricing" element={<Pricing />} />
          <Route path="booking/:id" element={<Booking />} />
          <Route path="payment-result" element={<PaymentResult />} />
          <Route path="payment-success" element={<PaymentResult />} />
          <Route path="payment" element={<Navigate to="/services" replace />} />
          <Route path="astrologers" element={<Astrologers />} />
          {['career', 'education', 'finance'].map((k) => <Route key={k} path={`${k}-astrology`} element={<Topic key={k} id={k} />} />)}
          <Route path="nakshatras" element={<Nakshatras />} />
          <Route path="planets" element={<Planets />} />
          <Route path="articles" element={<Articles />} />
          <Route path="articles/:slug" element={<Article />} />
          <Route path="courses" element={<Courses />} />
          <Route path="about" element={<About />} />
          <Route path="contact" element={<Contact />} />
          <Route path="faq" element={<Faq />} />
          <Route path="privacy" element={<CmsPage slug="privacy" title="Privacy policy" />} />
          <Route path="terms" element={<CmsPage slug="terms" title="Terms and conditions" />} />
          <Route path="p/:slug" element={<CmsPage />} />
          <Route path="register" element={<Register />} />
          <Route path="forgot-password" element={<Forgot />} />
          <Route path="reset-password" element={<Reset />} />
          <Route element={<Need />}><Route path="dashboard/*" element={<Account />} /></Route>
          <Route path="*" element={<Missing />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
