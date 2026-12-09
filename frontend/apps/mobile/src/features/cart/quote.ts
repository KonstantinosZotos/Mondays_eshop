/**
 * The cart priced by the server (POST /orders/quote/), the same calculation
 * as checkout: so the automatic discount and a full stamp card's reward show
 * in the cart too, and the cart and checkout always agree.
 */
import { unwrap } from '@mondays/api'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import { api } from '../../lib/api'
import type { Fulfilment } from '../stores/OrderSetup'
import type { CartLine } from './cart'

export function useQuote(
  storeSlug: string,
  fulfilment: Fulfilment,
  lines: CartLine[],
  options: { couponCode?: string; usePoints?: boolean; saveStampCards?: number[] } = {},
) {
  const { i18n } = useTranslation()
  const body = {
    store: storeSlug,
    fulfilment,
    coupon_code: options.couponCode ?? '',
    use_points: options.usePoints ?? false,
    save_stamp_cards: options.saveStampCards ?? [],
    lines: lines.map((line) => ({
      product_id: line.productId,
      quantity: line.quantity,
      choices: line.choices,
    })),
  }
  return useQuery({
    queryKey: ['quote', body, i18n.language],
    queryFn: async () => unwrap(await api.POST('/api/v1/orders/quote/', { body })),
    enabled: lines.length > 0,
    placeholderData: keepPreviousData, // keep showing the last totals while a change is priced
  })
}

/**
 * "Coupon SUMMER10", "Points", the automatic discount's title ("E-shop
 * discount") or the card's reward ("Coffee card: Freddo Espresso").
 */
export function discountLabel(
  t: TFunction,
  discount: { source: string; code: string; description: string },
): string {
  if (discount.source === 'coupon') return t('cart.coupon', { code: discount.code })
  if (discount.source === 'stamp_reward' || discount.source === 'automatic') {
    return discount.description
  }
  return t('points.label')
}
