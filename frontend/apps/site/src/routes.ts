import { type RouteConfig, route } from '@react-router/dev/routes'

import { LANGUAGES, localizedPath, PAGES } from './lib/paths'

/**
 * One route per page and language, all from the list in lib/paths.ts. The
 * same component serves both languages; it reads the language from the URL.
 */
export default [
  ...LANGUAGES.flatMap((lang) =>
    PAGES.map((page) =>
      // the legal pages share one file: the id tells them apart
      route(localizedPath(page.path, lang), page.file, { id: `${page.id}-${lang}` }),
    ),
  ),
  // files for search engines, not pages
  route('sitemap.xml', 'routes/sitemap.ts'),
  route('robots.txt', 'routes/robots.ts'),
] satisfies RouteConfig
