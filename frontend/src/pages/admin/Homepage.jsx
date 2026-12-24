import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, ChevronDown, Eye, EyeOff, Plus, Trash2 } from 'lucide-react'
import { Area, Button, Check, Input, Select, cx } from '../../ui/kit'
import { SettingForm } from './Content'
import { ImageField } from './parts'

const swap = (l, i, d) => { const n = [...l]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n }

/** An editable list of cards: add, remove, reorder. `children` draws the fields of one item. */
function Cards({ items, onChange, blank, add, children }) {
  return (
    <div className="space-y-4">
      {items.map((it, i) => <div key={i} className="rounded-2xl border border-line p-4 md:p-5">
        <div className="grid gap-4 md:grid-cols-2">{children(it, (o) => onChange(items.map((x, j) => (j === i ? { ...x, ...o } : x))))}</div>
        <div className="mt-4 flex gap-1 border-t border-line pt-3 text-haze"><Icon label="Move up" off={!i} on={() => onChange(swap(items, i, -1))}><ArrowUp className="size-5" /></Icon><Icon label="Move down" off={i === items.length - 1} on={() => onChange(swap(items, i, 1))}><ArrowDown className="size-5" /></Icon><Icon label="Remove" on={() => onChange(items.filter((_, j) => j !== i))}><Trash2 className="size-5" /></Icon></div>
      </div>)}
      <Button size="sm" kind="line" onClick={() => onChange([...items, blank])}><Plus className="size-4" />{add}</Button>
    </div>
  )
}
const Icon = ({ label, on, off, children }) => <button type="button" aria-label={label} title={label} disabled={off} onClick={on} className="grid size-9 place-items-center rounded-full hover:bg-dusk hover:text-moon disabled:opacity-30">{children}</button>

const SECTION = {
  philosophy: ['Story in the opening 3D scene', 'Three thoughts that pass while the camera flies through the sky'], banners: ['Banner carousel', 'Offers and announcements with a picture and a button'], explore: ['Explore Vedic astrology', 'Eight 3D cards that travel sideways'], ai: ['AI section', 'The live network of grahas and houses'],
  services: ['Consultations', 'Carousel of the services marked “Show on the home page”'], today: ['Today’s panchang', 'Calculated live'], journey: ['How it works', 'Four steps with turning glass sheets'], astrologer: ['Meet your astrologer', 'The first active astrologer'], stats: ['Numbers', 'Figures that count up'],
  testimonials: ['Testimonials', 'Carousel with stars'], articles: ['Articles', 'The newest published articles'], faq: ['Questions', 'Opens and closes'], cta: ['Closing screen', 'Sunrise over a planet'], explorer: ['3D sky explorer', 'Also on the Navagraha page'], nakshatras: ['Nakshatra list', 'All 27 names'],
}
const ELSEWHERE = { services: ['/admin/services', 'Edit services and prices'], astrologer: ['/admin/astrologers', 'Edit the profile and photo'], articles: ['/admin/articles', 'Write or edit articles'] }

function Content({ id, f, set }) {
  const c = f.copy[id], copy = (o) => set({ copy: { ...f.copy, [id]: { ...c, ...o } } })
  return (
    <div className="space-y-5">
      {c?.title !== undefined && <div className="grid gap-4 md:grid-cols-2"><Input label="Heading" value={c.title} onChange={(e) => copy({ title: e.target.value })} />{c.text !== undefined && id !== 'astrologer' && <Input label="Text below" value={c.text} onChange={(e) => copy({ text: e.target.value })} />}{id === 'cta' && <><Input label="Button" value={c.button} onChange={(e) => copy({ button: e.target.value })} /><Input label="Button opens" hint="A page such as /kundli, or an https address" value={c.to} onChange={(e) => copy({ to: e.target.value })} /></>}</div>}
      {id === 'philosophy' && <Cards items={c.chapters} onChange={(chapters) => copy({ chapters: chapters.slice(0, 3) })} blank={{ title: '', text: '' }} add="Add a thought (three at most)">{(x, on) => <><Input label="Heading" value={x.title} onChange={(e) => on({ title: e.target.value })} /><Area label="Text" rows={2} value={x.text} onChange={(e) => on({ text: e.target.value })} /></>}</Cards>}
      {id === 'journey' && <div className="grid gap-4 md:grid-cols-2">{c.steps.map((x, i) => <div key={i} className="space-y-3 rounded-2xl border border-line p-4"><Input label={`Step ${i + 1}`} value={x.title} onChange={(e) => copy({ steps: c.steps.map((y, j) => (j === i ? { ...y, title: e.target.value } : y)) })} /><Area label="Text" rows={2} value={x.text} onChange={(e) => copy({ steps: c.steps.map((y, j) => (j === i ? { ...y, text: e.target.value } : y)) })} /></div>)}</div>}
      {id === 'banners' && <Cards items={f.banners} onChange={(banners) => set({ banners })} blank={{ title: '', text: '', button: 'See more', link: '/services', imageUrl: '', enabled: true }} add="Add a banner">{(x, on) => <><Input label="Heading" value={x.title} onChange={(e) => on({ title: e.target.value })} /><Input label="Text" value={x.text} onChange={(e) => on({ text: e.target.value })} /><Input label="Button" value={x.button} onChange={(e) => on({ button: e.target.value })} /><Input label="Button opens" hint="A page such as /services, or an https address" value={x.link} onChange={(e) => on({ link: e.target.value })} /><ImageField label="Picture" value={x.imageUrl} onChange={(imageUrl) => on({ imageUrl })} /><Check label="Show this banner" checked={x.enabled} onChange={(e) => on({ enabled: e.target.checked })} /></>}</Cards>}
      {id === 'stats' && <><p className="text-haze">Only publish numbers you can back up. The section stays hidden while empty.</p><Cards items={f.stats} onChange={(stats) => set({ stats })} blank={{ value: '', label: '' }} add="Add a number">{(x, on) => <><Input label="Number" placeholder="1,200+" value={x.value} onChange={(e) => on({ value: e.target.value })} /><Input label="What it counts" value={x.label} onChange={(e) => on({ label: e.target.value })} /></>}</Cards></>}
      {id === 'testimonials' && <><p className="text-haze">Use words and ratings that clients have really given, and have their permission. The section stays hidden while empty.</p><Cards items={f.testimonials} onChange={(testimonials) => set({ testimonials })} blank={{ name: '', role: '', text: '', rating: 5, photoUrl: '' }} add="Add a testimonial">{(x, on) => <><Area className="md:col-span-2" label="What they said" rows={3} value={x.text} onChange={(e) => on({ text: e.target.value })} /><Input label="Name" value={x.name} onChange={(e) => on({ name: e.target.value })} /><Input label="City or occupation" value={x.role || ''} onChange={(e) => on({ role: e.target.value })} /><Select label="Stars" value={x.rating || 0} onChange={(e) => on({ rating: Number(e.target.value) })} options={[[0, 'Do not show'], [5, '5'], [4, '4'], [3, '3'], [2, '2'], [1, '1']]} /><ImageField label="Photo" value={x.photoUrl} onChange={(photoUrl) => on({ photoUrl })} /></>}</Cards></>}
      {id === 'faq' && <Cards items={f.faq} onChange={(faq) => set({ faq })} blank={{ q: '', a: '' }} add="Add a question">{(x, on) => <><Input label="Question" value={x.q} onChange={(e) => on({ q: e.target.value })} /><Area label="Answer" rows={2} value={x.a} onChange={(e) => on({ a: e.target.value })} /></>}</Cards>}
      {ELSEWHERE[id] && <Link className="link inline-block" to={ELSEWHERE[id][0]}>{ELSEWHERE[id][1]}</Link>}
      {!c && !['banners', 'stats', 'faq'].includes(id) && <p className="text-haze">This section fills itself. You can hide it or move it.</p>}
    </div>
  )
}

export default function Homepage() {
  const [open, setOpen] = useState('hero')
  const Row = (id, title, note, head, body) => (
    <div key={id} className={cx('panel overflow-hidden', open === id && '!border-iris/60')}>
      <div className="flex items-center gap-2 pr-3"><button type="button" aria-expanded={open === id} onClick={() => setOpen(open === id ? '' : id)} className="flex min-h-16 flex-1 items-center gap-4 px-5 py-3 text-left"><ChevronDown className={cx('size-5 shrink-0 text-haze transition-transform', open === id && 'rotate-180')} aria-hidden /><span><span className="block font-semibold">{title}</span><span className="block text-[.95rem] text-haze">{note}</span></span></button>{head}</div>
      {open === id && <div className="border-t border-line p-5 md:p-6">{body()}</div>}
    </div>
  )
  return <SettingForm name="homepage" title="Home page">{(f, set) => {
    const hero = (o) => set({ hero: { ...f.hero, ...o } }), news = f.copy.newsletter
    return <div className="max-w-5xl space-y-3">
      <p className="mb-5 text-haze">Open a section to change its words. The arrows set the order and the eye hides it. A text you change is shown as you wrote it in both languages.</p>
      {Row('hero', 'Opening screen', 'Headline, buttons and the 3D sky', null, () => <div className="space-y-6"><div className="grid gap-4 md:grid-cols-2"><Input label="Headline, first line" value={f.hero.title} onChange={(e) => hero({ title: e.target.value })} /><Input label="Headline, second line" value={f.hero.titleAccent} onChange={(e) => hero({ titleAccent: e.target.value })} /><Input className="md:col-span-2" label="Sentence below" value={f.hero.subtitle} onChange={(e) => hero({ subtitle: e.target.value })} /><ImageField label="Background picture, behind the 3D sky" value={f.hero.backgroundUrl} onChange={(backgroundUrl) => hero({ backgroundUrl })} /><Check label="Show the 3D sky" checked={f.hero.show3d} onChange={(e) => hero({ show3d: e.target.checked })} /></div><Cards items={f.hero.ctas} onChange={(ctas) => hero({ ctas })} blank={{ label: '', to: '/kundli' }} add="Add a button">{(x, on) => <><Input label="Button" value={x.label} onChange={(e) => on({ label: e.target.value })} /><Input label="Opens" hint="A page such as /kundli" value={x.to} onChange={(e) => on({ to: e.target.value })} /></>}</Cards></div>)}
      {Row('banner', 'Announcement bar', 'A thin line above every page', <span className="px-3 text-haze">{f.banner.enabled ? 'On' : 'Off'}</span>, () => <div className="grid gap-4 md:grid-cols-2"><Input label="Text" value={f.banner.text || ''} onChange={(e) => set({ banner: { ...f.banner, text: e.target.value } })} /><Input label="Link" value={f.banner.link || ''} onChange={(e) => set({ banner: { ...f.banner, link: e.target.value } })} /><Check label="Show it" checked={!!f.banner.enabled} onChange={(e) => set({ banner: { ...f.banner, enabled: e.target.checked } })} /></div>)}
      {f.sections.filter((s) => SECTION[s.id]).map((s) => { const i = f.sections.indexOf(s), [title, note] = SECTION[s.id]; return Row(s.id, title, note,
        <><Icon label={`${s.enabled ? 'Hide' : 'Show'} ${title}`} on={() => set({ sections: f.sections.map((x) => (x.id === s.id ? { ...x, enabled: !x.enabled } : x)) })}>{s.enabled ? <Eye className="size-5 text-leaf" /> : <EyeOff className="size-5" />}</Icon><Icon label={`Move ${title} up`} off={!i} on={() => set({ sections: swap(f.sections, i, -1) })}><ArrowUp className="size-5" /></Icon><Icon label={`Move ${title} down`} off={i === f.sections.length - 1} on={() => set({ sections: swap(f.sections, i, 1) })}><ArrowDown className="size-5" /></Icon></>,
        () => <Content id={s.id} f={f} set={set} />) })}
      {Row('footer', 'Footer and newsletter', 'The words at the bottom of every page', null, () => <div className="grid gap-4 md:grid-cols-2"><Input label="Newsletter heading" hint="Empty hides the newsletter" value={news.title} onChange={(e) => set({ copy: { ...f.copy, newsletter: { ...news, title: e.target.value } } })} /><Input label="Newsletter text" value={news.text} onChange={(e) => set({ copy: { ...f.copy, newsletter: { ...news, text: e.target.value } } })} /><Area className="md:col-span-2" label="Footer sentence" rows={2} value={f.footerText} onChange={(e) => set({ footerText: e.target.value })} /></div>)}
    </div>
  }}</SettingForm>
}
