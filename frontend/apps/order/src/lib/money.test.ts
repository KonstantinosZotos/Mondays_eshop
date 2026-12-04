import { describe, expect, it } from 'vitest'

import { formatPrice, toCents } from './money'

describe('toCents', () => {
  it.each([
    ['3.40', 340],
    ['0.1', 10],
    ['12', 1200],
    ['0.00', 0],
  ])('%s -> %i', (price, cents) => expect(toCents(price)).toBe(cents))

  it('avoids floating point errors', () => {
    expect(toCents('0.10') + toCents('0.20')).toBe(30) // 0.1 + 0.2 in floats is 0.30000000000000004
  })

  it('rejects text that is not a price', () => {
    expect(() => toCents('abc')).toThrow()
  })
})

describe('formatPrice', () => {
  it('formats per language', () => {
    expect(formatPrice(340, 'EUR', 'el')).toMatch(/3,40\s€/)
    expect(formatPrice(340, 'EUR', 'en')).toBe('€3.40')
  })
})

describe('formatTime', () => {
  it('uses a 24-hour clock in both languages', async () => {
    const { formatTime } = await import('./time')
    expect(formatTime('2026-12-07T13:58:00Z', 'el')).toBe('15:58')
    expect(formatTime('2026-12-07T13:58:00Z', 'en')).toBe('15:58')
  })
})
