/**
 * The site's pages and languages, in one place: routes.ts builds the routes
 * from it, the pre-render step builds every page from it, and links use it.
 *
 * Greek is the main language and has no prefix (/stores); English pages start
 * with /en (/en/stores). Paths are the same in both languages.
 */
export const LANGUAGES = ['el', 'en'] as const
export type Lang = (typeof LANGUAGES)[number]

export interface Page {
  id: string
  path: string // without the language prefix and slashes: '' is the home page
  file: string // the route module, relative to src/
}

export const PAGES: Page[] = [
  { id: 'home', path: '', file: 'routes/home.tsx' },
  { id: 'about', path: 'about', file: 'routes/about.tsx' },
  { id: 'stores', path: 'stores', file: 'routes/stores.tsx' },
  { id: 'store', path: 'stores/:slug', file: 'routes/store.tsx' }, // one page per store
  { id: 'rewards', path: 'rewards', file: 'routes/rewards.tsx' },
  { id: 'franchise', path: 'franchise', file: 'routes/franchise.tsx' },
  { id: 'gallery', path: 'gallery', file: 'routes/gallery.tsx' },
  { id: 'contact', path: 'contact', file: 'routes/contact.tsx' },
  { id: 'terms', path: 'legal/terms', file: 'routes/legal.tsx' },
  { id: 'privacy', path: 'legal/privacy', file: 'routes/legal.tsx' },
  { id: 'cookies', path: 'legal/cookies', file: 'routes/legal.tsx' },
]

/** '/stores' in Greek, '/en/stores' in English; the home page is '/' or '/en'. */
export function localizedPath(path: string, lang: Lang): string {
  const clean = path.replace(/^\/+|\/+$/g, '')
  if (lang === 'el') return `/${clean}`
  return clean ? `/en/${clean}` : '/en'
}

/** The language of a URL path. */
export function langOf(pathname: string): Lang {
  return pathname === '/en' || pathname.startsWith('/en/') ? 'en' : 'el'
}

/**
 * The language of the page a loader runs for. Moving between pages, React
 * Router asks for the page's data at "<page>.data" ("/en.data", and "/_.data"
 * for the home page), so that ending is removed first.
 */
export function langOfRequest(request: Request): Lang {
  const path = new URL(request.url).pathname.replace(/\.data$/, '').replace(/^\/_$/, '/')
  return langOf(path)
}

/** The same page in the other language, for the ΕΛ / EN switch. */
export function switchLanguage(pathname: string, lang: Lang): string {
  const path = langOf(pathname) === 'en' ? pathname.replace(/^\/en/, '') : pathname
  return localizedPath(path, lang)
}

/**
 * Every page in every language, for pre-rendering. Pages with a :slug get
 * one page per slug (the stores, from the API).
 */
export function allPaths(storeSlugs: string[] = []): string[] {
  const paths = PAGES.flatMap((page) =>
    page.path.includes(':slug')
      ? storeSlugs.map((slug) => page.path.replace(':slug', slug))
      : [page.path],
  )
  return paths.flatMap((path) => LANGUAGES.map((lang) => localizedPath(path, lang)))
}
