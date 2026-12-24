import { jsPDF } from 'jspdf'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { createElement } from 'react'
import KundliChart from './KundliChart'
import { NAKSHATRAS, PLANETS, SIGNS } from '../lib/jyotish'
import { day, degrees, words } from '../lib/format'

/** Draws a chart off screen and returns it as an image. The PDF text is English because jsPDF's built-in fonts are Latin only. */
async function image(props) {
  const box = document.createElement('div')
  const root = createRoot(box)
  flushSync(() => root.render(createElement(KundliChart, { ...props, lang: 'en', title: 'Kundli' })))
  const svg = box.querySelector('svg')
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  svg.setAttribute('width', 900)
  svg.setAttribute('height', 900)
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`
  await img.decode()
  const c = document.createElement('canvas')
  c.width = c.height = 900
  c.getContext('2d').drawImage(img, 0, 0, 900, 900)
  root.unmount()
  return c.toDataURL('image/jpeg', 0.92)
}

const latin = (s) => s.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').trim()

export async function kundliPdf(chart, birth, style) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210, M = 18
  let y = 0
  const head = (title) => {
    pdf.setFillColor(10, 14, 36).rect(0, 0, W, 24, 'F')
    pdf.setFont('times', 'bold').setFontSize(17).setTextColor(220, 193, 137).text('consultASTRO', M, 15)
    pdf.setFont('helvetica', 'normal').setFontSize(10).setTextColor(230, 226, 245).text(title, W - M, 15, { align: 'right' })
    y = 36
  }
  const section = (s) => { pdf.setFont('times', 'bold').setFontSize(14).setTextColor(29, 21, 71).text(s, M, y); y += 7 }
  const table = (cols, rows) => {
    pdf.setFontSize(9.5)
    const line = (r, bold) => { pdf.setFont('helvetica', bold ? 'bold' : 'normal').setTextColor(40, 36, 70); r.forEach((v, i) => pdf.text(String(v), M + cols[i], y)); pdf.setDrawColor(215, 210, 230).line(M, y + 2, W - M, y + 2); y += 6.6 }
    rows.forEach((r, i) => line(r, i === 0))
    y += 4
  }
  const sign = (i) => SIGNS[i].en
  const moon = chart.planets.find((p) => p.name === 'Moon')

  head('Kundli report')
  pdf.setFont('times', 'bold').setFontSize(22).setTextColor(29, 21, 71).text(latin(birth.label || '') || 'Birth chart', M, y); y += 8
  pdf.setFont('helvetica', 'normal').setFontSize(10.5).setTextColor(80, 76, 110).text(`${birth.date}  ${birth.time}  ${latin(birth.place.name)}  (UTC${chart.utcOffset}, ${chart.latitude.toFixed(3)}, ${chart.longitude.toFixed(3)})`, M, y); y += 8
  pdf.addImage(await image({ style, lagna: chart.lagna.sign, planets: chart.planets }), 'JPEG', M, y, 84, 84)
  pdf.addImage(await image({ style, lagna: chart.vargas.D9.lagna, planets: Object.entries(chart.vargas.D9.planets).map(([name, s]) => ({ name, sign: s })) }), 'JPEG', W - M - 84, y, 84, 84)
  y += 90
  pdf.setFontSize(10).text('D1, birth chart', M, y).text('D9, Navamsa', W - M - 84, y); y += 11
  table([0, 45, 90, 130], [['Lagna', 'Moon sign', 'Birth star', 'Running dasha'], [`${sign(chart.lagna.sign)}`, sign(moon.sign), `${NAKSHATRAS[moon.nakshatra].en} ${moon.pada}`, chart.currentDasha.map((d) => d.lord).join(' / ')]])
  section('Planetary positions')
  table([0, 27, 56, 76, 92, 137], [['Graha', 'Sign', 'Degree', 'House', 'Nakshatra', 'Condition'], ...chart.planets.map((p) => [PLANETS[p.name].en, sign(p.sign), degrees(p.degree).replace('°', ' deg ').replace('′', "'"), p.house, `${NAKSHATRAS[p.nakshatra].en} ${p.pada}`, [p.retrograde && !['Rahu', 'Ketu'].includes(p.name) && 'Retrograde', p.combust && 'Combust', words(p.dignity)].filter(Boolean).join(', ')])])

  pdf.addPage()
  head('Dasha and houses')
  section('Vimshottari Mahadasha')
  table([0, 45, 90], [['Lord', 'Begins', 'Ends'], ...chart.dashas.map((d) => [d.lord, day(d.start), day(d.end)])])
  const maha = chart.dashas.find((d) => d.lord === chart.currentDasha[0]?.lord && Date.parse(d.end) > Date.now())
  if (maha) { section(`Antardashas in ${maha.lord} Mahadasha`); table([0, 45, 90], [['Lord', 'Begins', 'Ends'], ...maha.sub.map((d) => [d.lord, day(d.start), day(d.end)])]) }
  section('Houses')
  table([0, 20, 55, 90], [['House', 'Sign', 'Lord', 'Lord placed in house'], ...chart.houses.map((h) => [h.number, sign(h.sign), h.lord, h.lordHouse])])

  const pages = pdf.getNumberOfPages()
  for (let i = 1; i <= pages; i++) pdf.setPage(i).setFont('helvetica', 'normal').setFontSize(8).setTextColor(110, 106, 140).text(`Engine ${chart.engineVersion}. ${chart.ayanamsaName} ayanamsa ${chart.ayanamsa.toFixed(4)}. Whole-sign houses, mean node. For reflection, not a guarantee of events.`, M, 290).text(`${i} / ${pages}`, W - M, 290, { align: 'right' })
  pdf.save(`Kundli ${latin(birth.label || '') || birth.date}.pdf`)
}

export function receiptPdf(p, site) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a5' })
  const fmt = (n) => `${p.currency} ${(n / 100).toFixed(2)}`
  pdf.setFillColor(10, 14, 36).rect(0, 0, 148, 22, 'F').setFont('times', 'bold').setFontSize(16).setTextColor(220, 193, 137).text(latin(site.brand) || 'consultASTRO', 12, 14)
  pdf.setFont('helvetica', 'normal').setFontSize(10).setTextColor(40, 36, 70)
  const rows = [['Payment receipt', `#${p.id}`], ['Date', day(p.paidAt)], ['Customer', latin(p.fullName) || p.email], ['Service', latin(p.serviceName)], ['Booking', `#${p.bookingId}`], ['Payment reference', `${p.provider} ${p.providerPaymentId}`], ['Amount paid', fmt(p.amountMinor)], ...(p.refundedMinor ? [['Refunded', fmt(p.refundedMinor)]] : []), ...(site.taxId ? [['Tax ID', latin(site.taxId)]] : [])]
  rows.forEach(([a, b], i) => { pdf.setFont('helvetica', 'normal').text(a, 12, 34 + i * 8).setFont('helvetica', 'bold').text(String(b), 136, 34 + i * 8, { align: 'right' }) })
  if (site.address) pdf.setFont('helvetica', 'normal').setFontSize(8).text(pdf.splitTextToSize(latin(site.address), 124), 12, 190)
  pdf.save(`Receipt ${p.id}.pdf`)
}
