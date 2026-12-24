import { useQuery } from '@tanstack/react-query'
import { get, post } from './api'

export const emptyBirth = { label: '', date: '', time: '', place: null }

export function checkBirth(b, t) {
  const e = {}
  if (!b.date) e.date = t('Enter the birth date', 'जन्म तिथि भरें')
  else if (b.date < '1800-01-01' || b.date > new Date().toISOString().slice(0, 10)) e.date = t('The date must be between 1800 and today', 'तिथि 1800 से आज के बीच हो')
  if (!b.time) e.time = t('Enter the birth time', 'जन्म समय भरें')
  if (!b.place) e.place = t('Choose a place from the list', 'सूची से स्थान चुनें')
  return e
}
export const toRequest = (b, ayanamsa) => ({ date: b.date, time: b.time, latitude: b.place.latitude, longitude: b.place.longitude, timezone: b.place.timezone, ...(ayanamsa && { ayanamsa }) })
export const fromProfile = (p) => ({ label: p.label, date: p.birthDate, time: p.birthTime.slice(0, 5), place: { name: p.place, country: '', latitude: p.latitude, longitude: p.longitude, timezone: p.timezone } })

export const saveProfile = (b) => post('/me/birth-profiles', { label: b.label || 'My chart', birthDate: b.date, birthTime: b.time, place: [b.place.name, b.place.country].filter(Boolean).join(', '), latitude: b.place.latitude, longitude: b.place.longitude, timezone: b.place.timezone })

export const useServices = () => useQuery({ queryKey: ['public', 'services'], queryFn: () => get('/services') })
export const useAstrologers = () => useQuery({ queryKey: ['public', 'astrologers'], queryFn: () => get('/public/astrologers') })
