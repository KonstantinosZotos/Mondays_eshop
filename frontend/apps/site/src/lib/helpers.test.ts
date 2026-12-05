import type { Store } from '@mondays/api'
import { describe, expect, it } from 'vitest'

import { common } from '../content/common'
import { fill, home, ordinal } from '../content/home'
import { allPaths, langOf, langOfRequest, localizedPath, switchLanguage } from './paths'
import { pageMeta } from './seo'
import { caps, phoneText, sharedDailyHours, shortName } from './stores'

describe('paths and languages', () => {
  it('puts English under /en and keeps Greek without a prefix', () => {
    expect(localizedPath('', 'el')).toBe('/')
    expect(localizedPath('', 'en')).toBe('/en')
    expect(localizedPath('/stores/', 'en')).toBe('/en/stores')
    expect(langOf('/en/stores')).toBe('en')
    expect(langOf('/energy')).toBe('el') // only /en itself and /en/... are English
  })

  it("finds the page's language in data requests too", () => {
    const request = (path: string) => new Request(`http://localhost${path}`)
    expect(langOfRequest(request('/en'))).toBe('en')
    expect(langOfRequest(request('/en.data'))).toBe('en') // moving to /en inside the site
    expect(langOfRequest(request('/en/stores.data'))).toBe('en')
    expect(langOfRequest(request('/_.data'))).toBe('el') // the Greek home page
  })

  it('switches a page to the other language', () => {
    expect(switchLanguage('/stores', 'en')).toBe('/en/stores')
    expect(switchLanguage('/en/stores', 'el')).toBe('/stores')
    expect(switchLanguage('/en', 'el')).toBe('/')
  })

  it('pre-renders every page in both languages', () => {
    expect(allPaths()).toEqual(expect.arrayContaining(['/', '/en']))
  })
})

describe('stores', () => {
  const store = (name: string, hours: [string, string][]) =>
    ({
      name,
      opening_hours: hours.map(([opens_at, closes_at], weekday) => ({
        weekday,
        opens_at,
        closes_at,
      })),
    }) as unknown as Store
  const everyDay = (opens: string, closes: string) =>
    Array.from({ length: 7 }, () => [opens, closes] as [string, string])

  it('writes Greek capitals without accents, the way Greek is written', () => {
    expect(caps('Καλλιθέα')).toBe('ΚΑΛΛΙΘΕΑ')
    expect(shortName(store("Monday's Αγ. Παρασκευή", []))).toBe('ΑΓ. ΠΑΡΑΣΚΕΥΗ')
  })

  it('shows one line of hours only when every store keeps the same hours every day', () => {
    const a = store('A', everyDay('07:00:00', '21:00:00'))
    const b = store('B', everyDay('07:00:00', '21:00:00'))
    const late = store('C', [
      ...everyDay('07:00:00', '21:00:00').slice(0, 6),
      ['07:00:00', '03:00:00'],
    ])
    expect(sharedDailyHours([a, b])).toBe('07:00 – 21:00')
    expect(sharedDailyHours([a, late])).toBeNull()
  })

  it('formats Greek phone numbers', () => {
    expect(phoneText('+302109519775')).toBe('210 951 9775')
  })
})

describe('content', () => {
  it('has the same texts in Greek and English', () => {
    const shape = (value: unknown): unknown =>
      Array.isArray(value)
        ? value.map(shape)
        : value && typeof value === 'object'
          ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]))
          : typeof value
    expect(shape(home.en)).toEqual(shape(home.el))
    expect(shape(common.en)).toEqual(shape(common.el))
  })

  it('fills in numbers from the API', () => {
    expect(fill(home.el.rewards.title[0], { free: ordinal(7, 'el') })).toBe('Ο 7ος ΚΑΦΕΣ')
    expect(fill(home.en.rewards.title[0], { free: ordinal(7, 'en') })).toBe('YOUR 7TH COFFEE')
    expect([1, 2, 3, 11, 22].map((n) => ordinal(n, 'en'))).toEqual([
      '1ST',
      '2ND',
      '3RD',
      '11TH',
      '22ND',
    ])
    expect(fill('{missing} stays', {})).toBe('{missing} stays')
  })
})

describe('search engine tags', () => {
  it('names the page, its official address and its other language', () => {
    const tags = pageMeta({ title: 'T', description: 'D', pathname: '/en' })
    expect(tags).toContainEqual({ title: 'T' })
    expect(tags).toContainEqual({
      tagName: 'link',
      rel: 'canonical',
      href: 'https://mondayscafe.gr/en',
    })
    expect(tags).toContainEqual({
      tagName: 'link',
      rel: 'alternate',
      hrefLang: 'el',
      href: 'https://mondayscafe.gr/',
    })
    expect(tags).toContainEqual({ property: 'og:locale', content: 'en_GB' })
  })
})
