import { useEffect, useState } from 'react'
import { Navigate, useLocation, useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import DOMPurify from 'dompurify'
import { get, message, post } from '../lib/api'
import { useApp, useSeo } from '../lib/app'
import { useAstrologers } from '../lib/data'
import { day } from '../lib/format'
import { Area, Button, Empty, Input, Loading, PageHead } from '../ui/kit'
import Jewel from '../ui/Jewel'
import FaqList from '../ui/FaqList'
import { Lift, Rise } from '../ui/motion'

export function Html({ html }) {
  return <div className="prose" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(html, { FORBID_TAGS: ['style', 'form', 'input'], FORBID_ATTR: ['style'] }) }} />
}

export function CmsPage({ slug: fixed, title }) {
  const slug = useParams().slug || fixed
  const { t, lang } = useApp()
  const q = useQuery({ queryKey: ['public', 'page', slug], queryFn: () => get(`/public/pages/${slug}`) })
  const p = q.data
  useSeo({ title: p?.seoTitle || p?.title || title, description: p?.seoDescription || p?.excerpt, image: p?.ogImage || p?.coverUrl, canonical: p?.canonicalUrl, noindex: p?.noindex || q.isError })
  if (q.isPending) return <Loading />
  if (!p) return fixed ? <><PageHead title={title} /><Empty title={t('This page is being prepared', 'यह पेज तैयार हो रहा है')}><Button to="/contact" className="mt-4">{t('Ask us about it', 'हमसे पूछें')}</Button></Empty></> : <Missing />
  return <><PageHead title={p.title}>{p.excerpt}</PageHead><div className="wrap py-16">{p.coverUrl && <img src={p.coverUrl} alt="" className="mb-10 max-h-[30rem] w-full rounded-[1.6rem] object-cover" />}<Html html={p.body} /><p className="mt-10 text-haze">{t('Updated', 'अद्यतन')} {day(p.updatedAt, lang)}</p></div></>
}

export function About() {
  const { t } = useApp()
  const { data } = useAstrologers()
  const facts = [[t('Calculated, then read', 'पहले गणना, फिर पठन'), t('Planet positions agree with Swiss Ephemeris reference values to within 0.02 degrees.', 'ग्रह स्थिति स्विस एफेमेरिस से 0.02 अंश के भीतर मेल खाती है।')], [t('AI that shows its facts', 'तथ्य दिखाने वाला AI'), t('It explains a finished chart and cannot move a planet.', 'AI पूरी कुंडली समझाता है, कोई ग्रह बदल नहीं सकता।')], [t('People for the hard questions', 'कठिन प्रश्नों के लिए ज्योतिषी'), t('Some things are better said to a person.', 'कुछ बातें किसी इंसान से कहना बेहतर है।')]]
  return <><CmsPage slug="about" title="About consultASTRO" /><section className="wrap pb-20"><div className="grid gap-5 md:grid-cols-3">{facts.map(([a, b], i) => <Lift key={a} i={i} className="panel p-8"><h2 className="!text-2xl">{a}</h2><p className="mt-3 text-haze">{b}</p></Lift>)}</div><div className="mt-12 flex flex-wrap gap-3"><Button to="/kundli">{t('Make your Kundli', 'अपनी कुंडली बनाएँ')}</Button>{data?.length > 0 && <Button kind="line" to="/astrologers">{t('Meet our astrologers', 'ज्योतिषियों से मिलें')}</Button>}</div></section></>
}

export function Missing() {
  const { t } = useApp()
  const { pathname } = useLocation()
  const q = useQuery({ queryKey: ['public', 'redirect', pathname], queryFn: () => get('/public/redirect', { path: pathname }), retry: false })
  const to = q.data?.toPath
  useSeo({ title: t('Page not found', 'पेज नहीं मिला'), noindex: true })
  useEffect(() => { if (to?.startsWith('https://')) location.replace(to) }, [to])
  if (q.isPending) return <Loading />
  if (to?.startsWith('/')) return <Navigate to={to} replace />
  return (
    <div className="relative -mt-18 grid min-h-[92svh] place-items-center overflow-hidden sky-well">
      <div className="wrap relative py-28 text-center"><Jewel name="nakshatra" eager sizes="360px" className="drift mx-auto mb-4 w-[min(22rem,70vw)]" /><Rise as="h1" text={t('We could not find that page', 'यह पेज नहीं मिला')} /><p className="mt-6 text-xl text-moon/85">{t('The address may have changed.', 'पता बदल गया होगा।')}</p><Button to="/" className="mt-9">{t('Go to the home page', 'मुखपृष्ठ पर जाएँ')}</Button></div></div>
  )
}

export function Contact() {
  const { t, site } = useApp()
  const [f, setF] = useState({ name: '', email: '', message: '' })
  const m = useMutation({ mutationFn: () => post('/public/contact', f) })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  useSeo({ title: t('Contact', 'संपर्क') })
  const ways = [site.email && [t('Email', 'ईमेल'), `mailto:${site.email}`, site.email], site.phone && [t('Phone', 'फ़ोन'), `tel:${site.phone.replace(/[^+\d]/g, '')}`, site.phone], site.whatsapp && ['WhatsApp', `https://wa.me/${site.whatsapp.replace(/\D/g, '')}`, site.whatsapp]].filter(Boolean)
  return (
    <>
      <PageHead title={t('Write to us', 'हमें लिखें')}>{t('About a booking, a payment or your chart. A person reads every message.', 'बुकिंग, भुगतान या कुंडली के बारे में। हर संदेश पढ़ा जाता है।')}</PageHead>
      <div className="wrap grid gap-12 py-16 md:grid-cols-[1.4fr_1fr]">
        {m.isSuccess ? <Empty title={t('Message received', 'संदेश मिल गया')}>{t('We will reply to', 'हम उत्तर देंगे')} {f.email}.</Empty> : (
          <form className="glass space-y-5 p-7 md:p-10" onSubmit={(e) => { e.preventDefault(); m.mutate() }}>
            <Input label={t('Name', 'नाम')} required maxLength={120} autoComplete="name" value={f.name} onChange={set('name')} /><Input label={t('Email', 'ईमेल')} type="email" required autoComplete="email" value={f.email} onChange={set('email')} />
            <Area label={t('Message', 'संदेश')} required maxLength={4000} rows={6} value={f.message} onChange={set('message')} />
            {m.isError && <p role="alert" className="text-rose">{message(m.error)}</p>}
            <Button type="submit" busy={m.isPending}>{t('Send message', 'संदेश भेजें')}</Button>
          </form>)}
        <dl className="space-y-7 md:pt-6">{ways.map(([a, href, b]) => <div key={a}><dt className="text-haze">{a}</dt><dd><a className="font-display text-2xl break-words hover:text-gold" href={href}>{b}</a></dd></div>)}{site.address && <div><dt className="text-haze">{t('Address', 'पता')}</dt><dd className="whitespace-pre-line">{site.address}</dd></div>}</dl>
      </div>
    </>
  )
}

const QUESTIONS = [
  ['How accurate are the calculations?', 'Planet positions agree with Swiss Ephemeris reference values to within 0.02 degrees for births between 1850 and 2100. The birth time you enter matters far more: four minutes moves the Lagna by about one degree.', 'गणना कितनी सटीक है?', '1850 से 2100 के बीच ग्रह स्थिति स्विस एफेमेरिस से 0.02 अंश के भीतर मेल खाती है। जन्म समय अधिक महत्वपूर्ण है: चार मिनट में लग्न लगभग एक अंश बदलता है।'],
  ['What if I do not know my birth time?', 'The Moon sign and most planets can still be read, but the Lagna, houses and exact dasha dates cannot be trusted. Tell the astrologer when you book.', 'जन्म समय न पता हो तो?', 'चंद्र राशि और अधिकतर ग्रह देखे जा सकते हैं, पर लग्न, भाव और दशा की तिथि विश्वसनीय नहीं रहती। बुकिंग में ज्योतिषी को बताएँ।'],
  ['Does the AI calculate my chart?', 'No. A fixed calculation engine works out the chart, and the AI only explains that result. It cannot change a placement.', 'क्या AI मेरी कुंडली बनाता है?', 'नहीं। गणना एक निश्चित इंजन करता है, AI केवल उसे समझाता है।'],
  ['Will the predictions come true?', 'Nobody can promise that. Astrology is a tradition for reflection, and it has not been scientifically validated as a way to predict events.', 'क्या भविष्यवाणी सच होगी?', 'कोई इसका वादा नहीं कर सकता। ज्योतिष चिंतन की परंपरा है, वैज्ञानिक रूप से प्रमाणित भविष्यवाणी नहीं।'],
]
export function Faq() {
  const { t, homepage } = useApp()
  const items = homepage.faq?.length ? homepage.faq : QUESTIONS.map(([q, a, qh, ah]) => ({ q: t(q, qh), a: t(a, ah) }))
  useSeo({ title: t('Questions', 'प्रश्न'), jsonLd: { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) } })
  return <><PageHead title={t('Questions people ask', 'आम प्रश्न')} /><div className="wrap py-16"><FaqList items={items} /></div></>
}

export function Courses() {
  const { t } = useApp()
  useSeo({ title: t('Astrology courses', 'ज्योतिष पाठ्यक्रम') })
  return <><PageHead title={t('Astrology courses', 'ज्योतिष पाठ्यक्रम')}>{t('Our courses are still being written.', 'हमारे विस्तृत ज्योतिष पाठ्यक्रम जल्द ही आ रहे हैं।')}</PageHead><Empty title={t('Start with the free articles', 'निःशुल्क लेखों से शुरू करें')}><Button to="/articles" className="mt-4">{t('Read articles', 'लेख पढ़ें')}</Button></Empty></>
}

const TOPICS = {
  career: { title: ['Work that fits your chart', 'कुंडली के अनुसार करियर'], intro: ['How Jyotish approaches vocation, timing and the shape of a working life.', 'ज्योतिष में कर्म, समय और कार्यक्षेत्र की दृष्टि।'], look: [['10th house and its lord', 'Public work, responsibility and the way you are seen', 'दशम भाव और दशमेश', 'कर्म, उत्तरदायित्व और पहचान'], ['Dashamsa (D10)', 'A finer chart read only for profession', 'दशमांश (D10)', 'केवल व्यवसाय के लिए सूक्ष्म कुंडली'], ['Saturn, Sun and Mercury', 'Endurance, authority and skill', 'शनि, सूर्य और बुध', 'धैर्य, अधिकार और कौशल'], ['Running dasha', 'Which themes are active in these years', 'वर्तमान दशा', 'इन वर्षों के सक्रिय विषय']], category: 'Career' },
  education: { title: ['How you learn, and when', 'शिक्षा और ज्योतिष'], intro: ['Reading aptitude and study rhythm from the chart.', 'कुंडली से रुचि और अध्ययन की लय।'], look: [['4th house', 'Schooling and the foundations of learning', 'चतुर्थ भाव', 'विद्यालय और शिक्षा की नींव'], ['5th house', 'Intelligence, creativity and memory', 'पंचम भाव', 'बुद्धि, रचनात्मकता और स्मृति'], ['Mercury and Jupiter', 'Detail and understanding', 'बुध और गुरु', 'सूक्ष्मता और समझ'], ['9th house', 'Higher study and teachers', 'नवम भाव', 'उच्च शिक्षा और गुरु']], category: 'Education' },
  finance: { title: ['Your relationship with money', 'धन और ज्योतिष'], intro: ['What the chart says about earning, saving and risk. This is not investment advice.', 'कमाई, बचत और जोखिम पर कुंडली की दृष्टि। यह निवेश सलाह नहीं है।'], look: [['2nd house', 'What you keep: savings and family resources', 'द्वितीय भाव', 'संचय: बचत और कुटुंब का धन'], ['11th house', 'What comes in: income and networks', 'एकादश भाव', 'आय और संपर्क'], ['8th and 12th houses', 'Shared money, sudden change and spending', 'अष्टम और द्वादश भाव', 'साझा धन, अचानक परिवर्तन और व्यय'], ['Jupiter and Venus', 'Growth and comfort', 'गुरु और शुक्र', 'विस्तार और सुख']], category: 'Finance' },
}
export function Topic({ id }) {
  const { t } = useApp()
  const c = TOPICS[id]
  useSeo({ title: t(...c.title), description: c.intro[0] })
  return (
    <>
      <PageHead title={t(...c.title)} art={{ career: 'career', education: 'jupiter', finance: 'mercury' }[id]} glow={{ career: '#3a5af0', education: '#e8a92c', finance: '#1fae6a' }[id]}>{t(...c.intro)}</PageHead>
      <div className="wrap grid gap-14 py-14 lg:grid-cols-[1.4fr_1fr]">
        <div><h2 className="text-2xl">{t('Where an astrologer looks', 'ज्योतिषी कहाँ देखते हैं')}</h2><dl className="mt-8 grid gap-5 sm:grid-cols-2">{c.look.map(([a, b, ah, bh], i) => <Lift key={a} i={i} className="panel p-7"><dt className="font-display text-2xl">{t(a, ah)}</dt><dd className="mt-2 text-haze">{t(b, bh)}</dd></Lift>)}</dl></div>
        <div className="glass space-y-4 self-start p-8 lg:sticky lg:top-24"><h2 className="text-2xl">{t('Try it on your own chart', 'अपनी कुंडली में देखें')}</h2><p className="text-haze">{t('Calculate your chart free, ask the AI, or talk it through with a person.', 'निःशुल्क कुंडली बनाएँ, AI से पूछें या ज्योतिषी से बात करें।')}</p><div className="flex flex-col items-start gap-3"><Button to="/kundli">{t('Generate Kundli', 'कुंडली बनाएँ')}</Button><Button kind="line" to="/ai-astrology">{t('Ask the AI', 'AI से पूछें')}</Button><Button kind="line" to="/services">{t('Book a consultation', 'परामर्श बुक करें')}</Button></div></div>
      </div>
    </>
  )
}
