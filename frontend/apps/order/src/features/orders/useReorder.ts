/**
 * "Order again" in two halves:
 *
 * 1. useStartReorder (account page, order page): asks before replacing a
 *    non-empty cart, remembers which order to repeat, and goes to the menu of
 *    the store currently chosen, or to the start page to choose one first.
 * 2. useApplyReorder (menu page): once that store's menu is loaded, fills the
 *    cart from the order and reports what couldn't be added.
 *
 * The order to repeat is kept in sessionStorage, so it survives choosing an
 * address on the start page (and even a reload), but not a new visit.
 */
import type { Menu, Order } from '@mondays/api'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

import { useCart } from '../cart/cartStore'
import { useOrderSetup } from '../stores/orderSetup'
import { orderQuery } from './queries'
import { linesFromOrder } from '@mondays/web'

const usePendingReorder = create<{ publicId: string | null }>()(
  persist((): { publicId: string | null } => ({ publicId: null }), {
    name: 'mondays.reorder',
    storage: createJSONStorage(() => sessionStorage),
  }),
)

export function useStartReorder() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const storeSlug = useOrderSetup((state) => state.storeSlug)
  const cartHasItems = useCart((state) => state.lines.length > 0)

  return (order: Pick<Order, 'public_id'>) => {
    if (cartHasItems && !window.confirm(t('reorder.replaceCart'))) return
    usePendingReorder.setState({ publicId: order.public_id })
    void navigate(storeSlug ? `/${storeSlug}` : '/')
  }
}

export interface ReorderResult {
  added: number
  skipped: number
}

export function useApplyReorder(storeSlug: string, menu: Menu | undefined) {
  const queryClient = useQueryClient()
  const publicId = usePendingReorder((state) => state.publicId)
  const [result, setResult] = useState<ReorderResult | null>(null)

  useEffect(() => {
    if (!publicId || !menu) return
    usePendingReorder.setState({ publicId: null }) // only once
    void queryClient
      .fetchQuery(orderQuery(publicId))
      .then((order) => {
        const { lines, skipped } = linesFromOrder(order, menu)
        if (lines.length > 0) useCart.getState().replaceLines(storeSlug, menu.currency, lines)
        setResult({ added: lines.reduce((sum, line) => sum + line.quantity, 0), skipped })
      })
      .catch(() => setResult({ added: 0, skipped: 0 }))
  }, [publicId, menu, storeSlug, queryClient])

  return { result, dismiss: () => setResult(null) }
}
