import type { Config } from '@react-router/dev/config'

import { loadStores } from './src/lib/data.server'
import { allPaths } from './src/lib/paths'

/**
 * The marketing site is plain HTML files, built once (no server needed):
 * - ssr: false   no Node server in production; any static host can serve it.
 * - prerender    every page is rendered to HTML at build time, in Greek and
 *                English, with its data (stores, products) already inside. Search
 *                engines see the full page, and it shows before any JavaScript runs.
 * The page then "hydrates": React takes over for the animations and live store
 * status.
 */
export default {
  appDirectory: 'src', // like the other apps (not the default "app")
  ssr: false,
  // every page, and one page per store (their addresses come from the API)
  prerender: async () => allPaths((await loadStores('el')).map((store) => store.slug)),
} satisfies Config
