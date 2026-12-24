import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { message, post } from '../lib/api'
import { useApp, useSeo } from '../lib/app'
import { PLANETS, name } from '../lib/jyotish'
import { checkBirth, emptyBirth, saveProfile, toRequest } from '../lib/data'
import BirthForm, { BirthFields } from '../kundli/BirthForm'
import DashaTimeline from '../kundli/DashaTimeline'
import KundliView from '../kundli/KundliView'
import { Button, PageHead, Problem, Select } from '../ui/kit'


const AYANAMSA = { LAHIRI: 'Lahiri (Chitrapaksha)', RAMAN: 'B.V. Raman', KRISHNAMURTI: 'Krishnamurti (KP)' }

function useChart() {
  return useMutation({ mutationFn: ({ birth, ayanamsa }) => post('/kundli/calculate', toRequest(birth, ayanamsa)).then((chart) => ({ chart, birth })) })
}

export function KundliPage() {
  const { t, user, astrology } = useApp()
  const [ayanamsa, setAyanamsa] = useState('')
  const [initial] = useState(() => { const d = new URLSearchParams(location.search).get('date'); return /^\d{4}-\d\d-\d\d$/.test(d || '') ? { ...emptyBirth, date: d } : emptyBirth })
  const q = useChart()
  const save = useMutation({ mutationFn: saveProfile, onSuccess: () => toast.success(t('Saved to your account', 'आपके खाते में सहेजा गया')), onError: (e) => toast.error(message(e)) })
  useSeo({ title: t('Free Kundli generator', 'निःशुल्क जन्म कुंडली'), description: 'Calculate a Vedic birth chart with houses, nakshatras, divisional charts and Vimshottari dasha.' })
  return (
    <>
      <PageHead art="kundli" glow="#3a4fd0" title={t('Your Kundli, calculated from the actual sky', 'आपकी कुंडली, वास्तविक आकाश की गणना से')}>{t('Enter the date, clock time and place of birth. The timezone, including historic changes, is worked out for you.', 'जन्म की तिथि, समय और स्थान भरें। समय क्षेत्र अपने आप निकाला जाता है।')}</PageHead>
      <div className="wrap py-14">
        {!q.data ? (
          <div className="glass mx-auto max-w-2xl p-7 md:p-10">
            <BirthForm initial={initial} busy={q.isPending} action={t('Generate Kundli', 'कुंडली बनाएँ')} onSubmit={(birth) => q.mutate({ birth, ayanamsa: ayanamsa || astrology.defaultAyanamsa })}>
              <Select label={t('Ayanamsa', 'अयनांश')} hint={t('Leave this as it is unless your astrologer uses another.', 'न पता हो तो न बदलें।')} value={ayanamsa || astrology.defaultAyanamsa} onChange={(e) => setAyanamsa(e.target.value)} options={astrology.ayanamsas.map((a) => [a, AYANAMSA[a] || a])} />
            </BirthForm>
            {q.isError && <div className="mt-6"><Problem error={q.error} /></div>}
          </div>
        ) : (
          <>
            <div className="mb-10 flex flex-wrap gap-3">
              <Button kind="line" size="sm" onClick={() => { q.reset(); save.reset() }}>{t('New chart', 'नई कुंडली')}</Button>
              {user ? <Button size="sm" busy={save.isPending} disabled={save.isSuccess} onClick={() => save.mutate(q.data.birth)}>{save.isSuccess ? t('Saved', 'सहेजा गया') : t('Save to my account', 'खाते में सहेजें')}</Button> : <Button size="sm" to="/register">{t('Create an account to save it', 'सहेजने के लिए खाता बनाएँ')}</Button>}
            </div>
            <KundliView chart={q.data.chart} birth={q.data.birth} />
          </>
        )}
      </div>
    </>
  )
}

export function DashaPage() {
  const { t, lang, astrology } = useApp()
  const q = useChart()
  useSeo({ title: t('Dasha analysis', 'दशा विश्लेषण'), description: 'Vimshottari mahadasha, antardasha and pratyantardasha dates from your birth details.' })
  return (
    <>
      <PageHead art="dasha" title={t('Which planet’s season are you in?', 'आप किस ग्रह की दशा में हैं?')}>{t('Vimshottari divides 120 years among nine grahas, starting from the star the Moon held at your birth.', 'विंशोत्तरी पद्धति 120 वर्षों को नौ ग्रहों में बाँटती है, जन्म नक्षत्र से शुरू होकर।')}</PageHead>
      <div className="wrap py-14">
        {q.data ? <><p className="mb-6 text-xl">{t('Running now', 'अभी चल रही')}: <b className="text-gold">{q.data.chart.currentDasha.map((d) => name(PLANETS[d.lord], lang)).join(' / ')}</b></p><DashaTimeline dashas={q.data.chart.dashas} birth={q.data.chart.birthUtc} lang={lang} t={t} /><Button kind="line" className="mt-8" onClick={() => q.reset()}>{t('New dates', 'नई तिथि')}</Button></>
          : <div className="glass mx-auto max-w-2xl p-7 md:p-10"><BirthForm busy={q.isPending} action={t('Show my dashas', 'मेरी दशा दिखाएँ')} onSubmit={(birth) => q.mutate({ birth, ayanamsa: astrology.defaultAyanamsa })} />{q.isError && <div className="mt-6"><Problem error={q.error} /></div>}</div>}
      </div>
    </>
  )
}

const KOOTA = { Varna: ['Shared outlook', 'वर्ण', 'दृष्टिकोण'], Vashya: ['Mutual pull', 'वश्य', 'आकर्षण'], Tara: ['Wellbeing', 'तारा', 'कुशलता'], Yoni: ['Physical ease', 'योनि', 'शारीरिक सामंजस्य'], 'Graha Maitri': ['Friendship of minds', 'ग्रह मैत्री', 'मानसिक मित्रता'], Gana: ['Temperament', 'गण', 'स्वभाव'], Bhakoot: ['Family and fortune', 'भकूट', 'परिवार और भाग्य'], Nadi: ['Health and lineage', 'नाड़ी', 'स्वास्थ्य और संतान'] }

/** The 36 points as 36 marks on a dial, lit up to the score. */
function Score({ value, max }) {
  return <svg viewBox="0 0 220 220" className="size-64" role="img" aria-label={`${value} / ${max}`}>{Array.from({ length: max }, (_, i) => { const a = (i / max) * Math.PI * 2 - Math.PI / 2; return <line key={i} x1={110 + Math.cos(a) * 82} y1={110 + Math.sin(a) * 82} x2={110 + Math.cos(a) * 102} y2={110 + Math.sin(a) * 102} stroke={i < value ? 'var(--color-gold)' : 'var(--color-line)'} strokeWidth="5" strokeLinecap="round" /> })}<text x="110" y="122" textAnchor="middle" fontSize="58" fill="var(--color-moon)" fontFamily="var(--font-display)">{value}</text><text x="110" y="148" textAnchor="middle" fontSize="17" fill="var(--color-haze)">/ {max}</text></svg>
}

export function Compatibility() {
  const { t } = useApp()
  const [groom, setGroom] = useState(emptyBirth), [bride, setBride] = useState(emptyBirth), [errors, setErrors] = useState([{}, {}])
  const q = useMutation({ mutationFn: () => post('/kundli/match', { groom: toRequest(groom), bride: toRequest(bride) }) })
  useSeo({ title: t('Marriage compatibility', 'विवाह गुण मिलान'), description: 'Ashtakoota guna milan: 36 points across eight kootas, with Manglik status.' })
  const submit = (e) => {
    e.preventDefault()
    const x = [checkBirth(groom, t), checkBirth(bride, t)]
    setErrors(x)
    if (!x.some((o) => Object.keys(o).length)) q.mutate()
  }
  const r = q.data
  return (
    <>
      <PageHead art="marriage" glow="#c23a6a" title={t('Two charts, eight measures, 36 points', 'दो कुंडली, आठ कूट, 36 गुण')}>{t('Ashtakoota compares the two Moon positions. It is one traditional lens on a relationship, not a verdict.', 'अष्टकूट दोनों चंद्र स्थितियों की तुलना करता है। यह एक पारंपरिक दृष्टि है, अंतिम निर्णय नहीं।')}</PageHead>
      <div className="wrap py-14">
        <form noValidate onSubmit={submit}>
          <div className="grid gap-7 lg:grid-cols-2">
            <fieldset className="glass p-7 md:p-9"><legend className="float-left mb-5 w-full font-display text-3xl">{t('Groom', 'वर')}</legend><BirthFields value={groom} onChange={setGroom} errors={errors[0]} /></fieldset>
            <fieldset className="glass p-7 md:p-9"><legend className="float-left mb-5 w-full font-display text-3xl">{t('Bride', 'वधू')}</legend><BirthFields value={bride} onChange={setBride} errors={errors[1]} /></fieldset>
          </div>
          <Button type="submit" busy={q.isPending} className="mt-8 w-full sm:w-auto">{t('Compare charts', 'गुण मिलाएँ')}</Button>
        </form>
        {q.isError && <div className="mt-8"><Problem error={q.error} /></div>}
        {r && (
          <div className="mt-14" aria-live="polite">
            <Score value={r.total} max={r.max} />
            <p className="mt-2 text-haze">{t('Many traditions look for 18 or more, and read the whole chart before deciding.', 'परंपरा में 18 या अधिक गुण देखे जाते हैं, पर निर्णय पूरी कुंडली देखकर होता है।')}</p>
            <ul className="mt-8 grid gap-x-12 md:grid-cols-2">{r.kootas.map((k) => (
              <li key={k.name} className="border-b border-line py-3"><div className="flex justify-between"><span><b>{t(k.name, KOOTA[k.name][1])}</b> <span className="text-haze">{t(KOOTA[k.name][0], KOOTA[k.name][2])}</span></span><span className="tabular-nums">{k.points} / {k.max}</span></div><div className="mt-2 h-1.5 rounded bg-line"><div className="h-full rounded bg-gold" style={{ width: `${(k.points / k.max) * 100}%` }} /></div></li>))}</ul>
            <p className="mt-6">{t('Mars in houses 1, 4, 7, 8 or 12 (Manglik)', 'मंगल 1, 4, 7, 8 या 12 भाव में (मांगलिक)')}: {t('groom', 'वर')} <b>{r.groomManglik ? t('yes', 'हाँ') : t('no', 'नहीं')}</b>, {t('bride', 'वधू')} <b>{r.brideManglik ? t('yes', 'हाँ') : t('no', 'नहीं')}</b>. <span className="text-haze">{t('Cancellation rules are not applied; an astrologer can check them.', 'दोष परिहार की जाँच ज्योतिषी से कराएँ।')}</span></p>
            <Button to="/services" className="mt-8">{t('Discuss this with an astrologer', 'ज्योतिषी से चर्चा करें')}</Button>
          </div>
        )}
      </div>
    </>
  )
}
