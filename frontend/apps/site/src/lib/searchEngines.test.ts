import { describe, expect, it } from 'vitest'

import { cookieList } from '../content/cookies'
import { nginxRules, oldSiteTarget } from './redirects'
import { robotsTxt, sitemapXml } from './sitemap'

const ORDER = 'https://order.mondayscafe.gr'

describe('addresses of the old site', () => {
  it.each([
    // as Google has them: %-encoded Greek, with the trailing slash
    [
      '/%cf%83%cf%87%ce%b5%cf%84%ce%b9%ce%ba%ce%ac-%ce%bc%ce%b5-%ce%b5%ce%bc%ce%ac%cf%82/',
      '/about',
    ],
    ['/%ce%bf%cf%81%ce%bf%ce%b9-%cf%87%cf%81%ce%b7%cf%83%ce%b7%cf%83/', '/legal/terms'],
    ['/πολιτικη-cookies', '/legal/cookies'],
    ['/my-account/orders/', `${ORDER}/account`],
    ['/shop/', `${ORDER}/`],
    ['/2017/09/27/fake-news-fashion/', 'gone'],
    ['/tag/beauty/', 'gone'],
    ['/about', null], // a new page: not an old address
    ['/orders-and-more', null],
    ['/%E0%A4%A', null], // broken encoding
  ])('%s → %s', (path, target) => {
    expect(oldSiteTarget(path, ORDER)).toBe(target)
  })

  it('writes the same rules for nginx', () => {
    const rules = nginxRules(ORDER)
    expect(rules).toContain('location ~ "^/σχετικά-με-εμάς/?$" { return 301 /about; }')
    expect(rules).toContain(`location ~ "^/my-account(/.*)?$" { return 301 ${ORDER}/account; }`)
    expect(rules).toContain('location ~ "^/tag(/.*)?$" { return 410; }')
  })
})

describe('files for search engines', () => {
  it('lists every page in both languages, with each other’s address', () => {
    const xml = sitemapXml(['mondays-tavros'], 'https://mondayscafe.gr', '2026-12-05')

    expect(xml).toContain('<loc>https://mondayscafe.gr/stores/mondays-tavros</loc>')
    expect(xml).toContain('<loc>https://mondayscafe.gr/en/stores/mondays-tavros</loc>')
    expect(xml).toContain(
      '<xhtml:link rel="alternate" hreflang="en" href="https://mondayscafe.gr/en/legal/cookies"/>',
    )
    expect(xml.match(/<url>/g)).toHaveLength(22) // 11 pages (one store) × 2 languages
  })

  it('points robots to the sitemap', () => {
    expect(robotsTxt('https://mondayscafe.gr')).toContain(
      'Sitemap: https://mondayscafe.gr/sitemap.xml',
    )
  })

  it('lists only the cookies the build can set', () => {
    expect(cookieList('el', { ga: '', ads: '' })).toEqual([])
    const names = cookieList('en', { ga: 'G-H9FEG6CR1T', ads: '' }).map((cookie) => cookie.name)
    expect(names).toEqual(['mondays-consent', '_ga', '_ga_H9FEG6CR1T'])
  })
})
