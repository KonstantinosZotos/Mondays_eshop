import { describe, expect, it } from 'vitest'

import { safeNext } from './next'

describe('safeNext', () => {
  it.each([
    ['/mondays-kallithea', '/mondays-kallithea'],
    ['/account?tab=1', '/account?tab=1'],
    [null, '/'],
    ['https://evil.example', '/'], // another website
    ['//evil.example', '/'], // "protocol-relative": also another website
    ['/\\evil.example', '/'],
  ])('%s -> %s', (value, expected) => expect(safeNext(value)).toBe(expected))
})
