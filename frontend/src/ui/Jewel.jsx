/* eslint-disable react-refresh/only-export-components */
import { cx } from './kit'

// Rendered pictures: src/art/<name>.webp at 800 px and <name>-m.webp at 560, <name>-s.webp at 400.
const files = import.meta.glob('../art/*.webp', { eager: true, query: '?url', import: 'default' })
const url = (n) => files[`../art/${n}.webp`]

/** The nine stones of the navaratna, one for each graha. `glow` lights the case the stone stands in. */
export const STONE = {
  Sun: ['sun', '#e0284f', 'Ruby', 'माणिक्य'], Moon: ['moon', '#cfd3ea', 'Pearl', 'मोती'], Mars: ['mars', '#ef4a30', 'Red coral', 'मूँगा'], Mercury: ['mercury', '#1fae6a', 'Emerald', 'पन्ना'], Jupiter: ['jupiter', '#e8a92c', 'Yellow sapphire', 'पुखराज'],
  Venus: ['venus', '#b9c6f2', 'Diamond', 'हीरा'], Saturn: ['saturn', '#3a5af0', 'Blue sapphire', 'नीलम'], Rahu: ['rahu', '#e0592a', 'Hessonite', 'गोमेद'], Ketu: ['ketu', '#b8a24a', 'Cat’s eye', 'लहसुनिया'],
}
const all = { art: 'navaratna', glow: '#6d45d9' }

/** The graha a consultation is traditionally read from; its stone stands for the subject. */
const RULES = [[/marriage|relation|love|match|विवाह/i, 'Venus'], [/business|trade|व्यापार/i, 'Mercury'], [/financ|money|wealth|educat|stud|exam|child|शिक्षा|धन/i, 'Jupiter'], [/health|wellbeing|स्वास्थ्य/i, 'Sun'], [/foreign|abroad|visa|विदेश/i, 'Rahu'], [/career|job|work|करियर/i, 'Saturn'], [/family|home|personal|परिवार/i, 'Moon'], [/property|land|legal/i, 'Mars'], [/spirit|moksha/i, 'Ketu']]
export function stoneOf(service) {
  const graha = (RULES.find(([r]) => r.test(service.title)) || (/complete|full|kundli|chart/i.test(service.title) ? null : RULES.find(([r]) => r.test(service.category || ''))) || [])[1]
  return graha ? { graha, art: STONE[graha][0], glow: STONE[graha][1] } : all
}

const NAMES = [['Sun', /\bsun\b|surya|सूर्य/i], ['Moon', /\bmoon\b|chandra|चंद्र/i], ['Mars', /\bmars\b|mangal|मंगल/i], ['Mercury', /mercury|budh|बुध/i], ['Jupiter', /jupiter|guru|गुरु|बृहस्पति/i], ['Venus', /venus|shukra|शुक्र/i], ['Saturn', /saturn|shani|शनि/i], ['Rahu', /rahu|राहु/i], ['Ketu', /ketu|केतु/i]]
const SUBJECTS = ['nakshatra', 'planets', 'dasha', 'kundli', 'varga']
/** Up to two stones for the grahas an article names; otherwise one of the instruments, chosen by its number. */
export function artFor(article) {
  const found = NAMES.filter(([, r]) => r.test(article.title)).slice(0, 2).map(([n]) => ({ art: STONE[n][0], glow: STONE[n][1] }))
  return found.length ? found : [{ art: SUBJECTS[Number(article.id) % SUBJECTS.length], glow: '#6d45d9' }]
}

/** Decoration, so it has no alternative text; whatever it stands for is always written beside it. */
export default function Jewel({ name, sizes = '320px', eager, className, ...rest }) {
  return <img src={url(name)} srcSet={`${url(`${name}-s`)} 400w, ${url(`${name}-m`)} 560w, ${url(name)} 800w`} sizes={sizes} width="800" height="800" alt="" loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async" draggable="false" className={cx('jewel', className)} {...rest} />
}

/** Two stones side by side, or one large one, cropped like a photograph. Used where an article has no picture of its own. */
export function Still({ of, className }) {
  const [a, b] = of
  return (
    <span className={cx('case relative block size-full overflow-hidden', className)} style={{ '--glow': a.glow, '--glow2': (b || a).glow }} aria-hidden>
      <Jewel name={a.art} sizes="(min-width: 64rem) 420px, 70vw" className={cx('absolute transition-transform duration-1000 ease-(--ease-out) group-hover:scale-105', b ? '-bottom-[16%] -left-[9%] w-[72%]' : 'top-1/2 left-1/2 w-[86%] -translate-1/2')} />
      {b && <Jewel name={b.art} sizes="(min-width: 64rem) 420px, 60vw" className="absolute -top-[14%] -right-[7%] w-[58%] transition-transform duration-1000 ease-(--ease-out) group-hover:scale-105" />}
    </span>
  )
}
