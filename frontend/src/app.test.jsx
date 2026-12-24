import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import proxy from '../api/proxy.js'
import KundliChart from './kundli/KundliChart'
import { checkBirth, emptyBirth } from './lib/data'
import { degrees, indiaDate, slugify } from './lib/format'
import { lahiri } from './lib/jyotish'
import { Prose } from './pages/Ai'
import { Html } from './pages/Info'
import { grahas, lagna, panchang } from './sky/positions'

const planets = [{ name: 'Sun', sign: 4, degree: 10.5, nakshatra: 9, pada: 1 }, { name: 'Saturn', sign: 9, degree: 2, nakshatra: 20, pada: 2, retrograde: true }]

describe('Kundli chart', () => {
  it.each(['north', 'south', 'east'])('draws 12 houses and selectable planets in the %s style', async (style) => {
    const pick = vi.fn()
    const { container } = render(<KundliChart style={style} lagna={5} planets={planets} title="D1" onSelect={pick} />)
    expect(container.querySelectorAll('polygon')).toHaveLength(12)
    await userEvent.click(screen.getByRole('button', { name: /Saturn, Capricorn 2°00′/ }))
    expect(pick).toHaveBeenCalledWith('Saturn')
  })
  it('puts the Lagna sign in the first house of a North Indian chart', () => {
    const { container } = render(<KundliChart style="north" lagna={5} planets={[]} title="D1" />)
    expect(container.querySelector('polygon title')).toHaveTextContent('House 1: Virgo')
  })
})

describe('sky positions', () => {
  it('matches the reference chart for 1990-08-15 05:00 UTC', () => {
    const at = Object.fromEntries(grahas(new Date('1990-08-15T05:00:00Z')).map((g) => [g.name, g.longitude]))
    // Calculated separately by the server engine, which is tested against Swiss Ephemeris.
    for (const [name, sign, degree] of [['Sun', 3, 28 + 23 / 60], ['Moon', 1, 18 + 55 / 60], ['Saturn', 8, 26 + 8 / 60], ['Rahu', 9, 12 + 45 / 60]]) expect(Math.abs(at[name] - (sign * 30 + degree))).toBeLessThan(0.04)
    expect(lahiri(new Date('2000-01-01T12:00:00Z'))).toBeCloseTo(23.8571, 3)
  })
})

it('works out the panchang and the rising sign', () => {
  // Swiss Ephemeris: Moon 48.92, Sun 118.39 sidereal, so 290.5 degrees apart; Virgo rising in Delhi.
  const at = new Date('1990-08-15T05:00:00Z')
  expect(panchang(at)).toMatchObject({ waxing: false, tithi: ['Dashami', 'दशमी'], nakshatra: 3, moonSign: 1, sunSign: 3 })
  expect(Math.floor(lagna(at, 28.65195, 77.23149) / 30)).toBe(5)
})

describe('untrusted text', () => {
  it('never turns AI output into markup', () => {
    const { container } = render(<Prose text={'## Title\n\n**bold** <img src=x onerror=alert(1)>'} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('b')).toHaveTextContent('bold')
  })
  it('strips scripts and handlers from stored pages', () => {
    const { container } = render(<Html html={'<p onclick="x()">ok</p><script>x()</script><a href="javascript:x()">l</a>'} />)
    expect(container.innerHTML).not.toMatch(/script|onclick/)
  })
})

describe('proxy', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })
  it('forwards path, query and visitor address, and never a visitor-supplied secret', async () => {
    vi.stubEnv('BACKEND_URL', 'https://api.example.com/')
    vi.stubEnv('PROXY_SECRET', 'real')
    const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    await proxy(new Request('https://site.test/api/proxy?__p=public/redirect&path=/old', { headers: { 'x-real-ip': '203.0.113.7', 'x-proxy-secret': 'fake', 'x-client-ip': '1.1.1.1' } }))
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('https://api.example.com/api/v1/public/redirect?path=%2Fold')
    expect([init.headers.get('x-proxy-secret'), init.headers.get('x-client-ip')]).toEqual(['real', '203.0.113.7'])
  })
  it('refuses to climb out of the API path and explains a missing setup', async () => {
    expect((await proxy(new Request('https://site.test/api/proxy?__p=x'))).status).toBe(503)
    vi.stubEnv('BACKEND_URL', 'https://api.example.com')
    expect((await proxy(new Request('https://site.test/api/proxy?__p=../../secret'))).status).toBe(400)
  })
})

it('formats and validates', () => {
  expect(degrees(28.99)).toBe('28°59′')
  expect(slugify('Śani & Rāhu: 2 lessons')).toBe('sani-rahu-2-lessons')
  expect(indiaDate(0, new Date('2026-12-31T19:00:00Z'))).toBe('2027-01-01')
  expect(Object.keys(checkBirth(emptyBirth, (en) => en))).toEqual(['date', 'time', 'place'])
})
