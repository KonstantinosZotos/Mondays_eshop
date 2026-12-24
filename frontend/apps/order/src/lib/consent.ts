/**
 * Cookie consent and Google Analytics on the ordering site: the shared code
 * in @mondays/web, so one choice covers mondayscafe.gr and
 * order.mondayscafe.gr. Build settings, set only by production builds:
 * VITE_GA_ID (Google Analytics, G-…) and VITE_GOOGLE_ADS_ID (AW-…).
 *
 * The events below are Google's standard shop events, so Analytics shows
 * them in its "Monetization" reports: added to cart, started checkout and
 * order placed. They are sent only when the visitor accepted statistics.
 */
import type { Order } from '@mondays/api'
import { type Cents, createConsent } from '@mondays/web'

import type { CartLine } from '../features/cart/cartStore'

export const consent = createConsent({
  gaId: import.meta.env.VITE_GA_ID ?? '',
  adsId: import.meta.env.VITE_GOOGLE_ADS_ID ?? '',
})

const euros = (cents: Cents) => cents / 100

function cartItems(lines: Pick<CartLine, 'productId' | 'name' | 'unitPrice' | 'quantity'>[]) {
  return lines.map((line) => ({
    item_id: String(line.productId),
    item_name: line.name,
    price: euros(line.unitPrice),
    quantity: line.quantity,
  }))
}

const cartValue = (lines: Pick<CartLine, 'unitPrice' | 'quantity'>[]) =>
  euros(lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0))

export function trackAddToCart(
  line: Pick<CartLine, 'productId' | 'name' | 'unitPrice' | 'quantity'>,
  currency: string,
) {
  consent.track('add_to_cart', { currency, value: cartValue([line]), items: cartItems([line]) })
}

export function trackBeginCheckout(lines: CartLine[], currency: string, store: string) {
  consent.track('begin_checkout', {
    currency,
    value: cartValue(lines),
    affiliation: store,
    items: cartItems(lines),
  })
}

export function trackPurchase(order: Order) {
  consent.track('purchase', {
    transaction_id: order.number,
    currency: order.currency,
    value: Number(order.total),
    shipping: Number(order.delivery_fee),
    affiliation: order.store.slug, // the same in both languages
    fulfilment: order.fulfilment,
    items: order.items.map((item) => ({
      item_id: String(item.product_id),
      item_name: item.product_name,
      price: Number(item.unit_price),
      quantity: item.quantity,
    })),
  })
}
