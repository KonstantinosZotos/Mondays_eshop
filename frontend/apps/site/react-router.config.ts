import { rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

import type { Config } from '@react-router/dev/config'

import { loadStores } from './src/lib/data.server'
import { allPaths } from './src/lib/paths'
import { nginxRules } from './src/lib/redirects'

/**
 * The marketing site is plain HTML files, built once (no server needed):
 * - ssr: false   no Node server in production; any static host can serve it.
 * - prerender    every page is rendered to HTML at build time, in Greek and
 *                English, with its data (stores, products) already inside. Search
 *                engines see the full page, and it shows before any JavaScript runs.
 * The page then "hydrates": React takes over for the animations and live store
 * status.
 * After the build, the redirects from the old site's addresses are written for
 * the web server (build/redirects.nginx.conf, outside the public files).
 */
export default {
  appDirectory: 'src', // like the other apps (not the default "app")
  ssr: false,
  // every page, one page per store (their addresses come from the API), and
  // the files for search engines
  prerender: async () => [
    ...allPaths((await loadStores('el')).map((store) => store.slug)),
    '/sitemap.xml',
    '/robots.txt',
  ],
  async buildEnd({ reactRouterConfig, viteConfig }) {
    const client = path.join(reactRouterConfig.buildDirectory, 'client')
    // pre-rendering also writes a data file for each file; these two aren't needed
    await rm(path.join(client, 'sitemap.xml.data'), { force: true })
    await rm(path.join(client, 'robots.txt.data'), { force: true })
    const orderUrl = String(viteConfig.env.VITE_ORDER_URL ?? 'http://localhost:5173')
    await writeFile(
      path.join(reactRouterConfig.buildDirectory, 'redirects.nginx.conf'),
      nginxRules(orderUrl.replace(/\/$/, '')),
    )
  },
} satisfies Config
