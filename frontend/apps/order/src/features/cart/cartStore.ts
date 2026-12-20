/**
 * The cart, kept in the browser with Zustand and saved in localStorage, so it
 * survives a page reload.
 *
 * Prices here are for display only. At checkout the server prices the cart
 * again from the ids (product and modifier ids) stored in each line.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import type { ApiModifierChoice, Cents } from '@mondays/web'

export interface CartLine {
  /** Same product, options and note = same key, so the quantities add up. */
  key: string
  productId: number
  name: string
  summary: string // "Medium, Oat milk"
  choices: ApiModifierChoice[]
  unitPrice: Cents
  quantity: number
  /** The customer's note for this product ("no ice"); missing in carts saved before notes. */
  notes?: string
}

export type NewCartLine = Omit<CartLine, 'key'>

interface CartState {
  storeSlug: string | null
  currency: string
  lines: CartLine[]
  addLine: (storeSlug: string, currency: string, line: NewCartLine) => void
  /** Empty the cart and fill it with these lines (ordering again). */
  replaceLines: (storeSlug: string, currency: string, lines: NewCartLine[]) => void
  setQuantity: (key: string, quantity: number) => void
  removeLine: (key: string) => void
  moveToStore: (storeSlug: string) => void
  clear: () => void
}

export const MAX_QUANTITY = 99 // same limit as the backend

export function lineKey(productId: number, choices: ApiModifierChoice[], notes = ''): string {
  const key = `${productId}:${JSON.stringify(choices)}`
  return notes ? `${key}:${notes}` : key // without a note, as in carts saved before notes
}

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      storeSlug: null,
      currency: 'EUR',
      lines: [],

      addLine: (storeSlug, currency, line) =>
        set((state) => {
          // A cart belongs to one store; switching stores goes through moveToStore.
          const lines = state.storeSlug === storeSlug ? state.lines : []
          const key = lineKey(line.productId, line.choices, line.notes)
          const existing = lines.find((l) => l.key === key)
          const updated = existing
            ? lines.map((l) =>
                l.key === key
                  ? { ...l, quantity: Math.min(l.quantity + line.quantity, MAX_QUANTITY) }
                  : l,
              )
            : [...lines, { ...line, key }]
          return { storeSlug, currency, lines: updated }
        }),

      replaceLines: (storeSlug, currency, lines) => {
        set({ storeSlug, currency, lines: [] })
        for (const line of lines) useCart.getState().addLine(storeSlug, currency, line)
      },

      setQuantity: (key, quantity) =>
        set((state) => ({
          lines:
            quantity <= 0
              ? state.lines.filter((l) => l.key !== key)
              : state.lines.map((l) =>
                  l.key === key ? { ...l, quantity: Math.min(quantity, MAX_QUANTITY) } : l,
                ),
        })),

      removeLine: (key) => set((state) => ({ lines: state.lines.filter((l) => l.key !== key) })),

      moveToStore: (storeSlug) => set({ storeSlug }),

      clear: () => set({ storeSlug: null, lines: [] }),
    }),
    { name: 'mondays.cart', version: 1 },
  ),
)

export function cartCount(lines: readonly CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0)
}

export function cartSubtotal(lines: readonly CartLine[]): Cents {
  return lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)
}
