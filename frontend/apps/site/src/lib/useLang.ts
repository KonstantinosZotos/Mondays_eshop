import { useLocation } from 'react-router'

import { langOf, type Lang, localizedPath } from './paths'

/** The page's language (from its URL) and a helper for links in that language. */
export function useLang(): { lang: Lang; to: (path: string) => string } {
  const { pathname } = useLocation()
  const lang = langOf(pathname)
  return { lang, to: (path: string) => localizedPath(path, lang) }
}
