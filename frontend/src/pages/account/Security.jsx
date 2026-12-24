import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { del, get, message, post } from '../../lib/api'
import { useApp } from '../../lib/app'
import { when, words } from '../../lib/format'
import { Button, Dialog, Input, Load, Status } from '../../ui/kit'

function Password() {
  const { t, user } = useApp()
  const [f, setF] = useState({ currentPassword: '', newPassword: '' })
  const cache = useQueryClient()
  const m = useMutation({ mutationFn: () => post('/auth/password', f), onSuccess: () => { toast.success(t('Password changed. Other devices were signed out.', 'पासवर्ड बदल गया। अन्य उपकरण साइन आउट हुए।')); setF({ currentPassword: '', newPassword: '' }); cache.invalidateQueries({ queryKey: ['sessions'] }) }, onError: (e) => toast.error(message(e)) })
  const min = user.role === 'SUPER_ADMIN' ? 12 : 8
  return <form className="max-w-md space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate() }}><h2 className="text-2xl">{t('Password', 'पासवर्ड')}</h2><Input label={t('Current password', 'वर्तमान पासवर्ड')} type="password" required autoComplete="current-password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} /><Input label={t('New password', 'नया पासवर्ड')} type="password" required minLength={min} hint={t(`At least ${min} characters`, `कम से कम ${min} अक्षर`)} autoComplete="new-password" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} /><Button type="submit" busy={m.isPending}>{t('Change password', 'पासवर्ड बदलें')}</Button></form>
}

function TwoFactor() {
  const { t, user, setUser } = useApp()
  const [setup, setSetup] = useState(null), [f, setF] = useState({ password: '', code: '' })
  const canvas = useRef()
  const on = user.totpEnabled
  const start = useMutation({ mutationFn: () => post('/auth/totp/start'), onSuccess: setSetup, onError: (e) => toast.error(message(e)) })
  const change = useMutation({ mutationFn: () => post(`/auth/totp/${on ? 'disable' : 'enable'}`, f), onSuccess: () => { setUser({ ...user, totpEnabled: !on }); setSetup(null); setF({ password: '', code: '' }); toast.success(on ? t('Two-factor sign-in is off', 'दो-चरणीय सुरक्षा बंद') : t('Two-factor sign-in is on', 'दो-चरणीय सुरक्षा चालू')) }, onError: (e) => toast.error(message(e)) })
  useEffect(() => { if (setup?.uri) import('qrcode').then((q) => canvas.current && q.toCanvas(canvas.current, setup.uri, { width: 200, margin: 2 })) }, [setup])
  return (
    <div><h2 className="text-2xl">{t('Two-factor sign-in', 'दो-चरणीय सुरक्षा')}</h2><p className="mt-2 max-w-xl text-haze">{on ? t('On. A code from your authenticator app is needed at every sign-in.', 'चालू। हर साइन इन पर ऐप का कोड लगेगा।') : t('Off. Add a code from an authenticator app so a stolen password is not enough.', 'बंद। ऑथेंटिकेटर ऐप का कोड जोड़ें ताकि केवल पासवर्ड पर्याप्त न हो।')}</p>
      <Button kind="line" className="mt-4" busy={start.isPending} onClick={() => (on ? setSetup({}) : start.mutate())}>{on ? t('Turn off', 'बंद करें') : t('Set up', 'सेट करें')}</Button>
      <Dialog open={!!setup} onClose={() => setSetup(null)} title={on ? t('Turn off two-factor sign-in', 'दो-चरणीय सुरक्षा बंद करें') : t('Scan with your authenticator app', 'ऑथेंटिकेटर ऐप से स्कैन करें')}>
        {setup?.uri && <div className="mb-5"><canvas ref={canvas} className="rounded" /><p className="mt-3 text-haze">{t('Or type this key:', 'या यह कुंजी लिखें:')} <code className="break-all text-moon">{setup.secret}</code></p></div>}
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); change.mutate() }}><Input label={t('6-digit code', '6 अंकों का कोड')} required inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.replace(/\D/g, '') })} /><Input label={t('Your password', 'आपका पासवर्ड')} type="password" required autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /><Button type="submit" busy={change.isPending} kind={on ? 'danger' : 'gold'}>{on ? t('Turn off', 'बंद करें') : t('Turn on', 'चालू करें')}</Button></form>
      </Dialog></div>
  )
}

const device = (ua = '') => [/(Edg|OPR|Chrome|Firefox|Safari)/.exec(ua)?.[1]?.replace('Edg', 'Edge').replace('OPR', 'Opera'), /(Windows|Android|iPhone|iPad|Mac OS|Linux)/.exec(ua)?.[1]].filter(Boolean).join(', ') || 'Unknown device'

export default function Security() {
  const { t, lang } = useApp()
  const cache = useQueryClient()
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: () => get('/auth/sessions') }), history = useQuery({ queryKey: ['login-history'], queryFn: () => get('/auth/login-history') })
  const end = useMutation({ mutationFn: (id) => del(`/auth/sessions/${id}`), onSuccess: () => cache.invalidateQueries({ queryKey: ['sessions'] }), onError: (e) => toast.error(message(e)) })
  return (
    <div className="space-y-12"><Password /><TwoFactor />
      <div><h2 className="mb-3 text-2xl">{t('Signed-in devices', 'साइन इन उपकरण')}</h2><Load q={sessions}>{(l) => l.map((s) => <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3"><div><b>{device(s.userAgent)}</b><p className="text-haze">{s.ip}, {t('last used', 'अंतिम उपयोग')} {when(s.lastSeenAt, lang)}</p></div>{s.current ? <Status value="ACTIVE">{t('This device', 'यह उपकरण')}</Status> : <Button kind="line" size="sm" onClick={() => end.mutate(s.id)}>{t('Sign out', 'साइन आउट')}</Button>}</div>)}</Load></div>
      <div><h2 className="mb-3 text-2xl">{t('Recent sign-ins', 'हाल के साइन इन')}</h2><Load q={history}>{(l) => <ul>{l.slice(0, 15).map((h, i) => <li key={i} className="flex flex-wrap justify-between gap-x-6 border-b border-line py-2"><span>{when(h.createdAt, lang)}</span><span className="text-haze">{device(h.userAgent)}, {h.ip}</span><Status value={h.success ? 'SUCCESS' : 'FAILED'}>{h.success ? t('Signed in', 'सफल') : words(h.reason)}</Status></li>)}</ul>}</Load></div>
    </div>
  )
}
