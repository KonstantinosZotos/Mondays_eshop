import { beforeEach, describe, expect, it } from 'vitest'

import { cartCount, cartSubtotal, type NewCartLine, useCart } from './cartStore'

const freddoMedium: NewCartLine = {
  productId: 1,
  name: 'Freddo Espresso',
  summary: 'Medium',
  choices: [{ modifier_id: 102, children: [] }],
  unitPrice: 300,
  quantity: 1,
}

describe('cart', () => {
  beforeEach(() => useCart.getState().clear())

  it('adds up the same product with the same options', () => {
    useCart.getState().addLine('syntagma', 'EUR', freddoMedium)
    useCart.getState().addLine('syntagma', 'EUR', { ...freddoMedium, quantity: 2 })

    const { lines } = useCart.getState()
    expect(lines).toHaveLength(1)
    expect(cartCount(lines)).toBe(3)
    expect(cartSubtotal(lines)).toBe(900)
  })

  it('keeps different options as separate lines', () => {
    useCart.getState().addLine('syntagma', 'EUR', freddoMedium)
    useCart.getState().addLine('syntagma', 'EUR', { ...freddoMedium, choices: [] })

    expect(useCart.getState().lines).toHaveLength(2)
  })

  it('keeps the same product with a different note as a separate line', () => {
    useCart.getState().addLine('syntagma', 'EUR', { ...freddoMedium, notes: 'No ice' })
    useCart.getState().addLine('syntagma', 'EUR', freddoMedium)
    useCart.getState().addLine('syntagma', 'EUR', { ...freddoMedium, notes: '' })

    const { lines } = useCart.getState()
    expect(lines.map((line) => [line.notes ?? '', line.quantity])).toEqual([
      ['No ice', 1],
      ['', 2], // no note and an empty note are the same
    ])
  })

  it('keeps the lines when moving to another store', () => {
    useCart.getState().addLine('syntagma', 'EUR', freddoMedium)
    useCart.getState().moveToStore('piraeus')

    expect(useCart.getState().storeSlug).toBe('piraeus')
    expect(useCart.getState().lines).toHaveLength(1)
  })

  it('changes quantities, and removes a line at zero', () => {
    useCart.getState().addLine('syntagma', 'EUR', freddoMedium)
    const { key } = useCart.getState().lines[0]

    useCart.getState().setQuantity(key, 5)
    expect(useCart.getState().lines[0].quantity).toBe(5)

    useCart.getState().setQuantity(key, 0)
    expect(useCart.getState().lines).toEqual([])
  })
})
