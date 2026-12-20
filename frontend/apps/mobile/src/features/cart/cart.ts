/**
 * The cart's rules, as pure functions (no React): adding the same product with
 * the same options adds up the quantity, a cart belongs to one store, and no
 * line goes above 99 (the backend's limit).
 *
 * Prices here are for display only. At checkout the server prices the cart
 * again from the ids (product and modifier ids) stored in each line.
 */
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

export interface Cart {
  storeSlug: string | null
  currency: string
  lines: CartLine[]
}

export type CartAction =
  | { type: 'add'; storeSlug: string; currency: string; line: NewCartLine }
  | { type: 'setQuantity'; key: string; quantity: number }
  | { type: 'remove'; key: string }
  | { type: 'moveToStore'; storeSlug: string }
  /** Empty the cart and fill it with these lines (ordering again). */
  | { type: 'replace'; storeSlug: string; currency: string; lines: NewCartLine[] }
  | { type: 'clear' }

export const MAX_QUANTITY = 99
export const EMPTY_CART: Cart = { storeSlug: null, currency: 'EUR', lines: [] }

export function lineKey(productId: number, choices: ApiModifierChoice[], notes = ''): string {
  const key = `${productId}:${JSON.stringify(choices)}`
  return notes ? `${key}:${notes}` : key // without a note, as in carts saved before notes
}

export function cartReducer(cart: Cart, action: CartAction): Cart {
  switch (action.type) {
    case 'add': {
      // A cart belongs to one store; switching stores goes through moveToStore.
      const lines = cart.storeSlug === action.storeSlug ? cart.lines : []
      const key = lineKey(action.line.productId, action.line.choices, action.line.notes)
      const existing = lines.find((line) => line.key === key)
      return {
        storeSlug: action.storeSlug,
        currency: action.currency,
        lines: existing
          ? lines.map((line) =>
              line.key === key
                ? {
                    ...line,
                    quantity: Math.min(line.quantity + action.line.quantity, MAX_QUANTITY),
                  }
                : line,
            )
          : [...lines, { ...action.line, key }],
      }
    }
    case 'setQuantity':
      return {
        ...cart,
        lines:
          action.quantity <= 0
            ? cart.lines.filter((line) => line.key !== action.key)
            : cart.lines.map((line) =>
                line.key === action.key
                  ? { ...line, quantity: Math.min(action.quantity, MAX_QUANTITY) }
                  : line,
              ),
      }
    case 'remove':
      return { ...cart, lines: cart.lines.filter((line) => line.key !== action.key) }
    case 'moveToStore':
      // Keep the cart: the new store's prices and stock are checked by the
      // cart quote, which flags anything the new store doesn't sell.
      return { ...cart, storeSlug: action.storeSlug }
    case 'replace':
      return action.lines.reduce<Cart>(
        (cart, line) =>
          cartReducer(cart, {
            type: 'add',
            storeSlug: action.storeSlug,
            currency: action.currency,
            line,
          }),
        { ...EMPTY_CART, storeSlug: action.storeSlug, currency: action.currency },
      )
    case 'clear':
      return EMPTY_CART
  }
}

export function cartCount(lines: readonly CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0)
}

export function cartSubtotal(lines: readonly CartLine[]): Cents {
  return lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)
}
