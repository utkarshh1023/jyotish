import { Body, Ecliptic, GeoVector, HelioVector, MakeTime, Rotation_EQJ_ECT, RotateVector, SiderealTime } from 'astronomy-engine'
import { lahiri } from '../lib/jyotish'

const wrap = (d) => ((d % 360) + 360) % 360

/** Heliocentric ecliptic longitudes: where each planet really is on its orbit at this moment. */
export function orbits(date) {
  return ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn'].map((name) => ({ name, longitude: Ecliptic(HelioVector(Body[name], date)).elon }))
}

/** Sidereal (Lahiri) longitudes of the nine grahas as seen from Earth. */
export function grahas(date) {
  const time = MakeTime(date)
  const rot = Rotation_EQJ_ECT(time)
  const shift = lahiri(date)
  const lon = (body) => { const v = RotateVector(rot, GeoVector(body, time, true)); return Math.atan2(v.y, v.x) * 180 / Math.PI }
  const T = time.tt / 36525
  const node = 125.0445479 - 1934.1362891 * T + 0.0020754 * T * T
  return [
    ...['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'].map((name) => ({ name, longitude: wrap(lon(Body[name]) - shift) })),
    { name: 'Rahu', longitude: wrap(node - shift) }, { name: 'Ketu', longitude: wrap(node + 180 - shift) },
  ]
}

/** Rising sign for a place, sidereal, in degrees. */
export function lagna(date, latitude, longitude) {
  const r = (d) => (d * Math.PI) / 180
  const ramc = r(SiderealTime(date) * 15 + longitude), e = r(23.4366)
  return wrap((Math.atan2(Math.cos(ramc), -(Math.sin(ramc) * Math.cos(e) + Math.tan(r(latitude)) * Math.sin(e))) * 180) / Math.PI - lahiri(date))
}

const TITHI = [['Pratipada', 'प्रतिपदा'], ['Dwitiya', 'द्वितीया'], ['Tritiya', 'तृतीया'], ['Chaturthi', 'चतुर्थी'], ['Panchami', 'पंचमी'], ['Shashthi', 'षष्ठी'], ['Saptami', 'सप्तमी'], ['Ashtami', 'अष्टमी'], ['Navami', 'नवमी'], ['Dashami', 'दशमी'], ['Ekadashi', 'एकादशी'], ['Dwadashi', 'द्वादशी'], ['Trayodashi', 'त्रयोदशी'], ['Chaturdashi', 'चतुर्दशी']]
const YOGA = [['Vishkambha', 'विष्कंभ'], ['Priti', 'प्रीति'], ['Ayushman', 'आयुष्मान'], ['Saubhagya', 'सौभाग्य'], ['Shobhana', 'शोभन'], ['Atiganda', 'अतिगंड'], ['Sukarma', 'सुकर्मा'], ['Dhriti', 'धृति'], ['Shula', 'शूल'], ['Ganda', 'गंड'], ['Vriddhi', 'वृद्धि'], ['Dhruva', 'ध्रुव'], ['Vyaghata', 'व्याघात'], ['Harshana', 'हर्षण'], ['Vajra', 'वज्र'], ['Siddhi', 'सिद्धि'], ['Vyatipata', 'व्यतीपात'], ['Variyana', 'वरीयान'], ['Parigha', 'परिघ'], ['Shiva', 'शिव'], ['Siddha', 'सिद्ध'], ['Sadhya', 'साध्य'], ['Shubha', 'शुभ'], ['Shukla', 'शुक्ल'], ['Brahma', 'ब्रह्म'], ['Indra', 'इंद्र'], ['Vaidhriti', 'वैधृति']]

/** Tithi, nakshatra and yoga at one moment. They depend only on the Sun and Moon, so they are the same everywhere on Earth. */
export function panchang(date) {
  const g = Object.fromEntries(grahas(date).map((p) => [p.name, p.longitude]))
  const apart = wrap(g.Moon - g.Sun), n = Math.floor(apart / 12), waxing = n < 15
  return {
    apart, waxing, tithi: n % 15 === 14 ? (waxing ? ['Purnima', 'पूर्णिमा'] : ['Amavasya', 'अमावस्या']) : TITHI[n % 15],
    nakshatra: Math.floor((g.Moon * 27) / 360), pada: Math.floor(((g.Moon * 108) / 360) % 4) + 1, yoga: YOGA[Math.floor((wrap(g.Moon + g.Sun) * 27) / 360)],
    moonSign: Math.floor(g.Moon / 30), sunSign: Math.floor(g.Sun / 30),
  }
}
