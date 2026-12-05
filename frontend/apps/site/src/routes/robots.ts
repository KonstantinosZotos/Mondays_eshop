import { robotsTxt } from '../lib/sitemap'
import { SITE_URL } from '../lib/site'

/** /robots.txt, written as a file when the site is built. */
export function loader() {
  return new Response(robotsTxt(SITE_URL), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
