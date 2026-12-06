import { afterEach, describe, expect, it, vi } from 'vitest'

import { randomId } from './id'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('randomId', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('uses the browser’s own when it has one', () => {
    expect(randomId()).toMatch(UUID_V4)
  })

  it('works without crypto.randomUUID (http:// pages, older Safari)', () => {
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })

    const ids = new Set(Array.from({ length: 50 }, randomId))

    expect([...ids].every((id) => UUID_V4.test(id))).toBe(true)
    expect(ids.size).toBe(50) // never the same twice
  })
})
