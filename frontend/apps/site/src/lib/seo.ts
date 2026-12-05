import type { MetaDescriptor } from 'react-router'

import { langOf, switchLanguage } from './paths'
import { CONTACT, SITE_URL } from './site'

/**
 * A page's <head> tags for search engines and link previews:
 * - title and description
 * - canonical: the one official address of the page
 * - hreflang: "this page also exists in English/Greek", so Google shows the
 *   right language (x-default: Greek, the main language)
 * - Open Graph: the title, text and picture shown when the link is shared
 */
export function pageMeta({
  title,
  description,
  pathname,
  image = '/og-image.jpg',
}: {
  title: string
  description: string
  pathname: string
  image?: string
}): MetaDescriptor[] {
  const lang = langOf(pathname)
  const url = (path: string) => `${SITE_URL}${path === '/' ? '/' : path.replace(/\/$/, '')}`
  return [
    { title },
    { name: 'description', content: description },
    { tagName: 'link', rel: 'canonical', href: url(pathname) },
    {
      tagName: 'link',
      rel: 'alternate',
      hrefLang: 'el',
      href: url(switchLanguage(pathname, 'el')),
    },
    {
      tagName: 'link',
      rel: 'alternate',
      hrefLang: 'en',
      href: url(switchLanguage(pathname, 'en')),
    },
    {
      tagName: 'link',
      rel: 'alternate',
      hrefLang: 'x-default',
      href: url(switchLanguage(pathname, 'el')),
    },
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: "Monday's" },
    { property: 'og:locale', content: lang === 'el' ? 'el_GR' : 'en_GB' },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:url', content: url(pathname) },
    { property: 'og:image', content: `${SITE_URL}${image}` },
    { name: 'twitter:card', content: 'summary_large_image' },
  ]
}

/**
 * Who we are, for search engines (schema.org): name, logo, social profiles
 * and phone. On the home page; Google may show it beside search results.
 */
export function organizationData(): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: "Monday's",
    url: `${SITE_URL}/`,
    logo: `${SITE_URL}/apple-touch-icon.png`,
    email: CONTACT.email,
    telephone: CONTACT.phone,
    sameAs: [CONTACT.instagram, CONTACT.facebook, CONTACT.youtube],
  })
}
