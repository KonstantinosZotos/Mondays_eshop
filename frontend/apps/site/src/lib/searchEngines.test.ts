import { describe, expect, it } from 'vitest'

import { cookieList } from '../content/cookies'
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { caddyRules, oldSiteTarget } from './redirects'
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
    ['/product/freddo-espresso/', `${ORDER}/`], // old shop product pages
    ['/product-category/kafes/', `${ORDER}/`],
    ['/2017/09/27/fake-news-fashion/', 'gone'],
    ['/tag/beauty/', 'gone'],
    ['/about', null], // a new page: not an old address
    ['/orders-and-more', null],
    ['/%E0%A4%A', null], // broken encoding
  ])('%s → %s', (path, target) => {
    expect(oldSiteTarget(path, ORDER)).toBe(target)
  })

  it('writes the same rules for Caddy, and the committed file is up to date', () => {
    const rules = caddyRules()
    expect(rules).toContain(
      '@old_0 path /σχετικά-με-εμάς /σχετικά-με-εμάς/\nredir @old_0 /about permanent',
    )
    expect(rules).toContain('redir @old_14 https://{$ORDER_HOST}/account permanent')
    expect(rules).toContain('@old_17 path /category /category/*\nrespond @old_17 410')

    // tests run from the site's folder (apps/site)
    const committed = readFileSync(
      path.resolve(process.cwd(), '../../../deploy/caddy/redirects.caddy'),
      'utf8',
    )
    expect(committed, 'run: pnpm --filter @mondays/site redirects').toBe(rules)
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
    expect(names).toEqual([
      'mondays-consent',
      'sessionid, csrftoken',
      'mondays.*',
      '_ga',
      '_ga_H9FEG6CR1T',
    ])
  })
})
