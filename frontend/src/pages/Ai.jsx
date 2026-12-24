import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { SendHorizontal, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { del, get, message, post } from '../lib/api'
import { useApp, useSeo } from '../lib/app'
import { Button, Loading, PageHead, cx } from '../ui/kit'

/** Shows the model's plain Markdown safely: React escapes everything, and only headings, bold and lists are styled. */
export function Prose({ text }) {
  const inline = (s) => s.split(/(\*\*[^*]+\*\*)/).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p))
  return <div className="space-y-3">{text.split(/\n{2,}/).map((b, i) => {
    const lines = b.split('\n')
    if (/^#{1,4} /.test(lines[0])) return <div key={i}><h3>{lines[0].replace(/^#+ /, '').replaceAll('**', '')}</h3>{lines.length > 1 && <p className="mt-1">{inline(lines.slice(1).join(' '))}</p>}</div>
    if (lines.every((l) => /^\s*([-*•]|\d+\.) /.test(l))) return <ul key={i} className="list-disc space-y-1 pl-6">{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*([-*•]|\d+\.) /, ''))}</li>)}</ul>
    return <p key={i} className="whitespace-pre-line">{inline(b)}</p>
  })}</div>
}

export default function Ai() {
  const { t, lang, user } = useApp()
  const cache = useQueryClient()
  const [id, setId] = useState(null), [profile, setProfile] = useState(''), [text, setText] = useState(''), [sent, setSent] = useState('')
  const end = useRef()
  useSeo({ title: t('AI astrology assistant', 'AI ज्योतिष सहायक'), description: 'Ask questions about your own Vedic chart. Placements are calculated first, then explained by AI in Hindi or English.' })
  const profiles = useQuery({ queryKey: ['profiles'], queryFn: () => get('/me/birth-profiles'), enabled: !!user })
  const list = useQuery({ queryKey: ['conversations'], queryFn: () => get('/me/conversations'), enabled: !!user })
  const chat = useQuery({ queryKey: ['conversation', id], queryFn: () => get(`/me/conversations/${id}`), enabled: !!user && !!id })
  const ask = useMutation({
    mutationFn: (question) => post('/ai/ask', { question, language: lang, ...(id ? { conversationId: id } : profile && { birthProfileId: Number(profile) }) }),
    onMutate: (q) => { setSent(q); setText('') },
    onSuccess: async (r) => { setId(r.conversationId); await cache.invalidateQueries({ queryKey: ['conversation', r.conversationId] }); cache.invalidateQueries({ queryKey: ['conversations'] }) },
    onError: (e, q) => { setText(q); toast.error(message(e)) },
    onSettled: () => setSent(''),
  })
  const remove = useMutation({ mutationFn: (x) => del(`/me/conversations/${x}`), onSuccess: (_, x) => { if (x === id) setId(null); cache.invalidateQueries({ queryKey: ['conversations'] }) } })
  const messages = id ? chat.data?.messages || [] : []
  useEffect(() => { if (messages.length || sent) end.current?.scrollIntoView({ block: 'nearest' }) }, [messages.length, sent])

  const prompts = [t('What does my current dasha ask of me?', 'मेरी वर्तमान दशा मुझसे क्या चाहती है?'), t('What kind of work suits my chart?', 'मेरी कुंडली के अनुसार कैसा काम उपयुक्त है?'), t('Explain my Moon and its nakshatra.', 'मेरे चंद्र और नक्षत्र को समझाइए।')]
  if (user === undefined) return <Loading />
  if (!user) return (
    <>
      <PageHead art="kundli" glow="#3a4fd0" title={t('Ask your chart a question', 'अपनी कुंडली से प्रश्न पूछें')}>{t('Your placements are calculated first. The AI then explains only what the calculation found, in Hindi or English.', 'पहले आपकी कुंडली की गणना होती है, फिर AI केवल उसी को हिंदी या अंग्रेज़ी में समझाता है।')}</PageHead>
      <div className="wrap grid gap-12 py-14 md:grid-cols-2">
        <ol className="space-y-6">{[[t('Your birth details', 'जन्म विवरण'), t('Date, time and place. Only you can see them.', 'तिथि, समय, स्थान। केवल आप देख सकते हैं।')], [t('A calculated chart', 'गणित कुंडली'), t('Positions, houses and dashas from the ephemeris.', 'ग्रह, भाव और दशा की खगोलीय गणना।')], [t('An explanation', 'व्याख्या'), t('Answers that keep calculated facts apart from traditional interpretation.', 'तथ्य और पारंपरिक अर्थ अलग-अलग।')]].map(([a, b], i) => <li key={a} className="flex gap-5"><span className="font-display text-3xl text-gold">{i + 1}</span><div><h2 className="!text-2xl">{a}</h2><p className="text-haze">{b}</p></div></li>)}</ol>
        <div className="glass self-start p-9"><h2 className="!text-3xl">{t('Sign in to begin', 'शुरू करने के लिए साइन इन करें')}</h2><p className="mt-2 text-haze">{t('An account keeps your conversations private and lets you return to them.', 'खाते से आपकी बातचीत निजी और सुरक्षित रहती है।')}</p><div className="mt-6 flex flex-wrap gap-3"><Button to="/register">{t('Create account', 'खाता बनाएँ')}</Button><Button to="/login" state={{ from: '/ai-astrology' }} kind="line">{t('Sign in', 'साइन इन')}</Button></div></div>
      </div>
    </>
  )
  return (
    <div className="wrap grid gap-8 py-8 lg:grid-cols-[16rem_1fr]">
      <aside>
        <Button kind="line" className="w-full" onClick={() => setId(null)}>{t('New conversation', 'नई बातचीत')}</Button>
        <ul className="mt-4 max-h-40 overflow-auto lg:max-h-[60dvh]">{list.data?.map((c) => <li key={c.id} className={cx('flex items-center rounded', c.id === id && 'bg-dusk')}><button type="button" className="min-w-0 flex-1 truncate px-3 py-2 text-left" onClick={() => setId(c.id)}>{c.title}</button><button type="button" aria-label={t('Delete conversation', 'बातचीत हटाएँ')} className="grid size-10 place-items-center text-haze hover:text-rose" onClick={() => remove.mutate(c.id)}><Trash2 className="size-4" /></button></li>)}</ul>
      </aside>
      <section className="flex min-h-[70dvh] flex-col">
        <h1 className="!text-[clamp(2.2rem,4vw,3.2rem)]">{t('Ask your chart', 'कुंडली से पूछें')}</h1>
        {!id && !sent && (
          <div className="mt-6">
            <label className="block max-w-md"><span className="mb-1 block font-medium">{t('Which chart?', 'कौन सी कुंडली?')}</span>
              <select className="field" value={profile} onChange={(e) => setProfile(e.target.value)}><option value="">{t('General question, no chart', 'सामान्य प्रश्न, बिना कुंडली')}</option>{profiles.data?.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
            {profiles.data && !profiles.data.length && <p className="mt-2 text-haze">{t('For personal answers,', 'व्यक्तिगत उत्तर के लिए')} <Link className="link" to="/dashboard/birth-details">{t('add your birth details', 'जन्म विवरण जोड़ें')}</Link>.</p>}
            <div className="mt-6 flex flex-col items-start gap-2">{prompts.map((p) => <button key={p} type="button" className="rounded-full border border-line px-5 py-2.5 text-left transition-colors hover:border-iris hover:bg-violet/15" onClick={() => setText(p)}>{p}</button>)}</div>
          </div>
        )}
        <div className="mt-6 flex-1 space-y-6" aria-live="polite">
          {id && chat.isPending && <Loading />}
          {messages.map((m) => (m.role === 'user' ? <p key={m.id} className="ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-md bg-violet px-5 py-3 text-white whitespace-pre-line">{m.content}</p> : <div key={m.id} className="max-w-3xl glass p-6"><Prose text={m.content} /></div>))}
          {sent && <><p className="ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-md bg-violet px-5 py-3 text-white">{sent}</p><p role="status" className="text-haze">{t('Reading the chart…', 'कुंडली पढ़ी जा रही है…')}</p></>}
          <div ref={end} />
        </div>
        <form className="sticky bottom-0 mt-6 bg-night/90 py-4 backdrop-blur" onSubmit={(e) => { e.preventDefault(); if (text.trim() && !ask.isPending) ask.mutate(text.trim()) }}>
          <div className="flex items-end gap-3"><textarea aria-label={t('Your question', 'आपका प्रश्न')} className="field" rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form.requestSubmit() } }} placeholder={t('Type your question', 'अपना प्रश्न लिखें')} /><Button type="submit" busy={ask.isPending} disabled={!text.trim() || ask.isPending} aria-label={t('Send', 'भेजें')}><SendHorizontal className="size-5" /></Button></div>
          <p className="mt-2 text-[.95rem] text-haze">{t('AI can be wrong. Interpretations follow tradition and are not predictions of fact.', 'AI से गलती हो सकती है। व्याख्या परंपरा पर आधारित है, निश्चित भविष्यवाणी नहीं।')}</p>
        </form>
      </section>
    </div>
  )
}
