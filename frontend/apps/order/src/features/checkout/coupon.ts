/**
 * The coupon code the customer typed, or got from a link such as
 * mondayscafe.gr/?coupon=SUMMER10 (marketing emails, social posts). Kept in
 * localStorage until an order uses it, so it survives browsing the menu.
 */
import { unwrap } from '@mondays/api'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { api } from '../../lib/api'
import type { CartLine } from '../cart/cartStore'
import type { Fulfilment } from '../stores/orderSetup'

interface CouponState {
  code: string
  setCode: (code: string) => void
  clear: () => void
}

export const useCouponCode = create<CouponState>()(
  persist(
    (set) => ({
      code: '',
      setCode: (code) => set({ code: code.trim().toUpperCase() }),
      clear: () => set({ code: '' }),
    }),
    { name: 'mondays.coupon', version: 1 },
  ),
)

/** Picks up ?coupon=CODE from any page's link, then removes it from the address bar. */
export function useCouponFromLink() {
  const [params, setParams] = useSearchParams()
  const fromLink = params.get('coupon')
  useEffect(() => {
    if (!fromLink) return
    useCouponCode.getState().setCode(fromLink)
    setParams(
      (current) => {
        current.delete('coupon')
        return current
      },
      { replace: true },
    )
  }, [fromLink, setParams])
}

/**
 * The checkout summary (POST /orders/quote/): the cart priced by the server,
 * with the coupon's discount (or the reason it can't be used) and points.
 */
export function useCheckoutQuote(
  storeSlug: string,
  fulfilment: Fulfilment,
  lines: CartLine[],
  couponCode: string,
  usePoints = false,
  saveStampCards: number[] = [],
) {
  const { i18n } = useTranslation()
  const body = {
    store: storeSlug,
    fulfilment,
    coupon_code: couponCode,
    use_points: usePoints,
    save_stamp_cards: saveStampCards,
    lines: lines.map((line) => ({
      product_id: line.productId,
      quantity: line.quantity,
      choices: line.choices,
    })),
  }
  return useQuery({
    queryKey: ['cart-quote', 'checkout', body, i18n.language],
    queryFn: async ({ signal }) =>
      unwrap(await api.POST('/api/v1/orders/quote/', { body, signal })),
    enabled: lines.length > 0,
    placeholderData: keepPreviousData,
  })
}
