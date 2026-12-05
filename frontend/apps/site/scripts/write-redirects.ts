// Writes deploy/caddy/redirects.caddy from src/lib/redirects.ts.
// Run with: pnpm --filter @mondays/site redirects
import { writeFileSync } from 'node:fs'

import { caddyRules } from '../src/lib/redirects.ts'

const target = new URL('../../../../deploy/caddy/redirects.caddy', import.meta.url)
writeFileSync(target, caddyRules())
console.log(`Written: ${target.pathname}`)
