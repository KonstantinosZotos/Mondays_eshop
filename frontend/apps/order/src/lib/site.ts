/**
 * Links to the marketing site. Its address comes from VITE_SITE_URL, set where
 * the app is built (deploy/docker-compose.yml: https://<SITE_HOST>); without
 * it, the site's development server.
 */
export const SITE_URL = (import.meta.env.VITE_SITE_URL ?? 'http://localhost:5175').replace(
  /\/+$/,
  '',
)

/**
 * A page of the site in the app's language: Greek pages have no prefix
 * (/stores), English ones start with /en (/en/stores). '' is the home page.
 */
export function sitePage(path: string, language: string): string {
  if (language === 'en') return `${SITE_URL}/en${path ? `/${path}` : ''}`
  return `${SITE_URL}/${path}`
}
