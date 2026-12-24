export const rupees = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: Number(n) % 1 ? 2 : 0 }).format(Number(n) || 0)
export const money = (minor, currency) => new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency: currency || 'INR' }).format((Number(minor) || 0) / 100)
const locale = (lang) => (lang === 'hi' ? 'hi-IN' : 'en-IN')
export const day = (d, lang) => (d ? new Date(d).toLocaleDateString(locale(lang), { day: 'numeric', month: 'short', year: 'numeric' }) : '')
export const when = (d, lang) => (d ? new Date(d).toLocaleString(locale(lang), { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '')
export const words = (s) => (s ? s.toLowerCase().replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase()) : '')
export const degrees = (d) => { const m = Math.floor(d * 60); return `${Math.floor(m / 60)}°${String(m % 60).padStart(2, '0')}′` }
export const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 120)
/** yyyy-mm-dd in India, where the business day is counted. */
export const indiaDate = (offsetDays = 0, from = new Date()) => new Date(from.getTime() + offsetDays * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
export const isFuture = (d) => !!d && Date.parse(d) > Date.now()
