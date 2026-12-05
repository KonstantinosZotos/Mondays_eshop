import { LANGUAGES, localizedPath, PAGES } from './paths'

/**
 * sitemap.xml: every page in both languages, so search engines find them all,
 * each with its other-language address (the same hreflang links the pages
 * carry). Built with the site, so new stores are in it after the next build.
 */
export function sitemapXml(storeSlugs: string[], siteUrl: string, today: string): string {
  const url = (path: string) => `${siteUrl}${path}`
  const paths = PAGES.flatMap((page) =>
    page.path.includes(':slug')
      ? storeSlugs.map((slug) => page.path.replace(':slug', slug))
      : [page.path],
  )
  const entries = paths.flatMap((path) => {
    const alternates = [
      ...LANGUAGES.map(
        (lang) =>
          `    <xhtml:link rel="alternate" hreflang="${lang}" href="${url(localizedPath(path, lang))}"/>`,
      ),
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${url(localizedPath(path, 'el'))}"/>`,
    ].join('\n')
    return LANGUAGES.map(
      (lang) =>
        `  <url>\n    <loc>${url(localizedPath(path, lang))}</loc>\n    <lastmod>${today}</lastmod>\n${alternates}\n  </url>`,
    )
  })
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n')
}

/** robots.txt: everything may be indexed; here is the sitemap. */
export function robotsTxt(siteUrl: string): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`
}
