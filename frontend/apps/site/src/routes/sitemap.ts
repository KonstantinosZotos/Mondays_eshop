import { loadStores } from '../lib/data.server'
import { sitemapXml } from '../lib/sitemap'
import { SITE_URL } from '../lib/site'

/** /sitemap.xml, written as a file when the site is built. */
export async function loader() {
  const stores = await loadStores('el')
  const today = new Date().toISOString().slice(0, 10)
  return new Response(
    sitemapXml(
      stores.map((store) => store.slug),
      SITE_URL,
      today,
    ),
    {
      headers: { 'Content-Type': 'application/xml; charset=utf-8' },
    },
  )
}
