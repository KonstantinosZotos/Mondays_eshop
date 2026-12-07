/**
 * Addresses of the old mondayscafe.gr (WordPress), and where they go now, so
 * links and Google results keep working:
 * - real pages move to their new address (301: "moved for good", and Google
 *   moves the page's ranking with it)
 * - the old shop and account pages go to the ordering app
 * - the theme's demo blog posts, categories and tags are "gone" (410), so
 *   Google drops them
 *
 * The production web server (Caddy) does this, with deploy/caddy/redirects.caddy,
 * written from this list by `pnpm --filter @mondays/site redirects` (a test checks the
 * two match). The not-found page also checks this list, as a fallback.
 *
 * Paths are decoded (Greek letters, not %ce%b4…) and without the trailing slash.
 */

type Rule =
  | { from: string; to: string; prefix?: boolean } // to: a page here, or "order:/path" in the ordering app
  | { from: string; gone: true; prefix?: boolean } // prefix: also everything under it

export const OLD_SITE: Rule[] = [
  { from: '/σχετικά-με-εμάς', to: '/about' },
  { from: '/επικοινωνία', to: '/contact' },
  { from: '/δηλωση-προστασιας', to: '/legal/privacy' },
  { from: '/οροι-χρησησ', to: '/legal/terms' }, // spelled with σ at the end on the old site
  { from: '/οροι-χρησης', to: '/legal/terms' },
  { from: '/πολιτικη-cookies', to: '/legal/cookies' },
  { from: '/shop', to: 'order:/', prefix: true },
  { from: '/product', to: 'order:/', prefix: true }, // WooCommerce product pages
  { from: '/product-category', to: 'order:/', prefix: true },
  { from: '/order', to: 'order:/' },
  { from: '/shopping-cart', to: 'order:/' },
  { from: '/checkout', to: 'order:/', prefix: true },
  { from: '/compare', to: 'order:/' },
  { from: '/order-tracking', to: 'order:/account' },
  { from: '/my-account', to: 'order:/account', prefix: true },
  { from: '/blog', gone: true },
  { from: '/feed', gone: true, prefix: true },
  { from: '/category', gone: true, prefix: true },
  { from: '/tag', gone: true, prefix: true },
  { from: '/author', gone: true, prefix: true },
  { from: '/elementor-hf', gone: true, prefix: true },
]

const YEAR_POST = /^\/20\d\d\/\d\d\// // the demo posts: /2017/09/27/fake-news-fashion/

function resolve(to: string, orderUrl: string): string {
  return to.startsWith('order:') ? `${orderUrl}${to.slice('order:'.length)}` : to
}

/** Where an old address goes: a new address, "gone", or null when it isn't an old one. */
export function oldSiteTarget(pathname: string, orderUrl: string): string | 'gone' | null {
  let path: string
  try {
    path = decodeURIComponent(pathname)
  } catch {
    return null // not valid %-encoding: not one of ours
  }
  path = path.replace(/\/+$/, '') || '/'
  if (YEAR_POST.test(`${path}/`)) return 'gone'
  for (const rule of OLD_SITE) {
    if (path === rule.from || (rule.prefix && path.startsWith(`${rule.from}/`))) {
      return 'gone' in rule ? 'gone' : resolve(rule.to, orderUrl)
    }
  }
  return null
}

/**
 * The same rules for Caddy, imported inside the site's `route { … }`, before
 * the page files. The ordering app's address comes from Caddy's settings.
 */
export function caddyRules(): string {
  const lines = [
    '# Old mondayscafe.gr (WordPress) addresses. Written from',
    '# frontend/apps/site/src/lib/redirects.ts by `pnpm --filter @mondays/site redirects`:',
    '# change that file, not this one.',
    '',
    '@old_post path_regexp ^/20[0-9]{2}/[0-9]{2}/',
    'respond @old_post 410',
  ]
  OLD_SITE.forEach((rule, i) => {
    // Caddy compares the decoded address, so the Greek letters are written as they are
    const paths = rule.prefix ? [rule.from, `${rule.from}/*`] : [rule.from, `${rule.from}/`]
    lines.push(`@old_${i} path ${paths.join(' ')}`)
    lines.push(
      'gone' in rule
        ? `respond @old_${i} 410`
        : `redir @old_${i} ${resolve(rule.to, 'https://{$ORDER_HOST}')} permanent`,
    )
  })
  return `${lines.join('\n')}\n`
}
