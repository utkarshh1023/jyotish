import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { login, message, post } from '../lib/api'
import { useApp, useSeo } from '../lib/app'
import Jewel from '../ui/Jewel'
import { Button, Dial, Input, Loading } from '../ui/kit'
import { Logo, ThemeButton } from '../ui/Layout'

const Shell = ({ title, children }) => <div className="relative -mt-18 grid min-h-[92svh] place-items-center overflow-hidden sky-well"><div className="relative grid w-full max-w-6xl items-center justify-items-center gap-6 px-5 pt-28 pb-14 lg:grid-cols-2 lg:gap-16"><Jewel name="navaratna" eager sizes="(min-width: 64rem) 540px, 1px" className="drift w-full max-w-[34rem] max-lg:hidden" /><div className="glass w-full max-w-[29rem] p-8 md:p-10"><h1 className="mb-8 !text-4xl">{title}</h1>{children}</div></div></div>

export function Login({ admin }) {
  const { t, enter, user } = useApp()
  const go = useNavigate(), from = useLocation().state?.from || (admin ? '/admin' : '/dashboard')
  const [f, setF] = useState({ email: '', password: '', code: '' })
  useSeo({ title: admin ? t('Admin login', 'एडमिन लॉगिन') : t('Sign in', 'साइन इन'), noindex: true })
  const m = useMutation({ mutationFn: () => login(f), onSuccess: (r) => { enter(r); go(from, { replace: true }) } })
  const code = m.error?.response?.data?.code, totp = code === 'TOTP_REQUIRED' || code === 'TOTP_INVALID' || f.code
  if (user === undefined) return <Loading />
  if (user && m.isIdle) return <Navigate to={from} replace />
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-5 py-6 sm:px-12"><div className="flex items-center justify-between"><Logo /><ThemeButton /></div>
        <div className="m-auto w-full max-w-md py-10">
          <h1 className="!text-[3.2rem]">{admin ? t('Admin login', 'एडमिन लॉगिन') : t('Sign in', 'साइन इन')}</h1>
          <p className="mt-2 mb-8 text-haze">{admin ? t('Only the owner’s account can open the dashboard.', 'डैशबोर्ड केवल मालिक के खाते से खुलता है।') : t('Your charts, bookings and conversations are waiting.', 'आपकी कुंडली, बुकिंग और बातचीत यहाँ मिलेंगी।')}</p>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate() }}>
            <Input label={t('Email', 'ईमेल')} type="email" autoComplete="username" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            <Input label={t('Password', 'पासवर्ड')} type="password" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
            {totp && <Input label={t('6-digit code from your authenticator app', 'ऑथेंटिकेटर ऐप का 6 अंकों का कोड')} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.replace(/\D/g, '') })} />}
            {m.isError && code !== 'TOTP_REQUIRED' && <p role="alert" className="text-rose">{message(m.error)}{code === 'WRONG_AREA' && <> <Link className="link" to={admin ? '/login' : '/admin/login'}>{admin ? t('Customer sign in', 'ग्राहक साइन इन') : t('Admin login', 'एडमिन लॉगिन')}</Link></>}</p>}
            <Button type="submit" busy={m.isPending} className="w-full">{admin ? t('Open dashboard', 'डैशबोर्ड खोलें') : t('Sign in', 'साइन इन')}</Button>
          </form>
          <p className="mt-6 flex justify-between gap-4">{admin ? <Link className="link" to="/login">{t('Customer sign in', 'ग्राहक साइन इन')}</Link> : <Link className="link" to="/register">{t('Create account', 'खाता बनाएँ')}</Link>}<Link className="link" to="/forgot-password">{t('Forgot password?', 'पासवर्ड भूल गए?')}</Link></p>
          {!admin && <p className="mt-6 border-t border-line pt-5 text-haze">{t('Running the site?', 'साइट के मालिक हैं?')} <Link className="link" to="/admin/login">{t('Admin login', 'एडमिन लॉगिन')}</Link></p>}
        </div>
      </div>
      <div className="relative hidden place-items-center overflow-hidden border-l border-line sky-well lg:grid"><Dial className="absolute w-[min(56rem,130%)] text-gold/25" /><Jewel name={admin ? 'kundli' : 'navaratna'} eager sizes="560px" className="drift relative w-[min(35rem,82%)]" /></div>
    </div>
  )
}

export function Register() {
  const { t, enter, user, lang } = useApp()
  const go = useNavigate()
  const [f, setF] = useState({ fullName: '', email: '', phone: '', password: '' })
  useSeo({ title: t('Create account', 'खाता बनाएँ'), noindex: true })
  const m = useMutation({ mutationFn: () => post('/auth/register', { ...f, language: lang }), onSuccess: (r) => { enter(r); go('/dashboard/birth-details', { replace: true }) } })
  const fields = m.error?.response?.data?.fields || {}, set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  if (user === undefined) return <Loading />
  if (user && m.isIdle) return <Navigate to="/dashboard" replace />
  return (
    <Shell title={t('Create your account', 'अपना खाता बनाएँ')}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate() }}>
        <Input label={t('Full name', 'पूरा नाम')} required autoComplete="name" maxLength={120} value={f.fullName} onChange={set('fullName')} error={fields.fullName} />
        <Input label={t('Email', 'ईमेल')} type="email" required autoComplete="email" value={f.email} onChange={set('email')} error={fields.email} />
        <Input label={t('Phone (optional)', 'फ़ोन (वैकल्पिक)')} type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} error={fields.phone} />
        <Input label={t('Password', 'पासवर्ड')} type="password" required minLength={8} autoComplete="new-password" hint={t('At least 8 characters', 'कम से कम 8 अक्षर')} value={f.password} onChange={set('password')} />
        {m.isError && !Object.keys(fields).length && <p role="alert" className="text-rose">{message(m.error)}</p>}
        <Button type="submit" busy={m.isPending} className="w-full">{t('Create account', 'खाता बनाएँ')}</Button>
      </form>
      <p className="mt-4 text-haze">{t('By creating an account you accept the', 'खाता बनाकर आप स्वीकार करते हैं')} <Link className="link" to="/terms">{t('terms', 'शर्तें')}</Link> {t('and', 'और')} <Link className="link" to="/privacy">{t('privacy policy', 'गोपनीयता नीति')}</Link>.</p>
      <p className="mt-4">{t('Already have an account?', 'पहले से खाता है?')} <Link className="link" to="/login">{t('Sign in', 'साइन इन')}</Link></p>
    </Shell>
  )
}

export function Forgot() {
  const { t } = useApp()
  const [email, setEmail] = useState('')
  const m = useMutation({ mutationFn: () => post('/auth/forgot-password', { email }) })
  useSeo({ title: t('Reset password', 'पासवर्ड बदलें'), noindex: true })
  return <Shell title={t('Reset your password', 'पासवर्ड बदलें')}>{m.isSuccess ? <p className="text-lg">{t('If that email has an account, a reset link is on its way. It works for 30 minutes.', 'यदि इस ईमेल का खाता है तो लिंक भेजा गया है। यह 30 मिनट तक मान्य है।')}</p> : <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate() }}><Input label={t('Email', 'ईमेल')} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />{m.isError && <p role="alert" className="text-rose">{message(m.error)}</p>}<Button type="submit" busy={m.isPending} className="w-full">{t('Send reset link', 'लिंक भेजें')}</Button></form>}</Shell>
}

export function Reset() {
  const { t } = useApp()
  const [token] = useState(() => location.hash.slice(1)) // kept after #, so it never reaches server logs
  const [password, setPassword] = useState('')
  const m = useMutation({ mutationFn: () => post('/auth/reset-password', { token, password }) })
  useSeo({ title: t('New password', 'नया पासवर्ड'), noindex: true })
  return <Shell title={t('Choose a new password', 'नया पासवर्ड चुनें')}>{m.isSuccess ? <><p className="text-lg">{t('Password changed. All other devices were signed out.', 'पासवर्ड बदल गया। अन्य सभी उपकरण साइन आउट हो गए।')}</p><Button to="/login" className="mt-6">{t('Sign in', 'साइन इन')}</Button></> : <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate() }}><Input label={t('New password', 'नया पासवर्ड')} type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />{m.isError && <p role="alert" className="text-rose">{message(m.error)}</p>}<Button type="submit" busy={m.isPending} disabled={!token || m.isPending} className="w-full">{t('Change password', 'पासवर्ड बदलें')}</Button></form>}</Shell>
}
