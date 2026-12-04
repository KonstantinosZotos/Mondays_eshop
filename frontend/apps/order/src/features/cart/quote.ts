/**
 * The server's price for the cart (POST /stores/<slug>/cart/quote/). Asked
 * again whenever the cart, the store, delivery/pickup or the language changes.
 */
import { unwrap } from '@mondays/api'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { api } from '../../lib/api'
import type { Fulfilment } from '../stores/orderSetup'
import type { CartLine } from './cartStore'

export function useCartQuote(storeSlug: string, fulfilment: Fulfilment, lines: CartLine[]) {
  const { i18n } = useTranslation()
  const body = {
    fulfilment,
    lines: lines.map((line) => ({
      product_id: line.productId,
      quantity: line.quantity,
      choices: line.choices,
    })),
  }
  return useQuery({
    queryKey: ['cart-quote', storeSlug, body, i18n.language],
    queryFn: async ({ signal }) =>
      unwrap(
        await api.POST('/api/v1/stores/{slug}/cart/quote/', {
          params: { path: { slug: storeSlug } },
          body,
          signal,
        }),
      ),
    enabled: lines.length > 0,
    // Keep showing the previous totals while the new ones load (no flicker).
    placeholderData: keepPreviousData,
  })
}
