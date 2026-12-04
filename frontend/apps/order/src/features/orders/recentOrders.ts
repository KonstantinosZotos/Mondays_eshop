/**
 * The "your order" bubble's data.
 *
 * - This device remembers the orders it placed in the last 24 hours (guests
 *   have no account, so this is the only way to find their orders again),
 *   and which ones the customer closed with ✕.
 * - The server answers with those orders plus, for logged-in customers,
 *   their orders from other devices (GET /api/v1/orders/recent/).
 */
import { type OrderSummary, unwrap } from '@mondays/api'
import { useQuery } from '@tanstack/react-query'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { api } from '../../lib/api'
import { useIsLoggedIn } from '../account/session'
import { ACTIVE } from './queries'

const DAY = 24 * 60 * 60_000
/** A finished order still shows its ending for a while ("Completed. Enjoy!"). */
const SHOW_FINISHED_FOR = 15 * 60_000

interface RecentOrdersState {
  placed: { id: string; at: number }[]
  dismissed: string[]
  remember: (id: string) => void
  dismiss: (id: string) => void
}

export const useRecentOrderIds = create<RecentOrdersState>()(
  persist(
    (set) => ({
      placed: [],
      dismissed: [],
      remember: (id) =>
        set((state) => {
          const recent = state.placed.filter((order) => Date.now() - order.at < DAY)
          return { placed: [{ id, at: Date.now() }, ...recent].slice(0, 10) }
        }),
      dismiss: (id) => set((state) => ({ dismissed: [id, ...state.dismissed].slice(0, 20) })),
    }),
    { name: 'mondays.recent-orders', version: 1 },
  ),
)

export function useRecentOrders() {
  const loggedIn = useIsLoggedIn()
  const ids = useRecentOrderIds((state) => state.placed).map((order) => order.id)
  return useQuery({
    queryKey: ['recent-orders', ids, loggedIn],
    queryFn: async ({ signal }) =>
      unwrap(await api.GET('/api/v1/orders/recent/', { params: { query: { ids } }, signal })),
    enabled: ids.length > 0 || loggedIn,
    // Often while an order is in progress, rarely otherwise (a logged-in
    // customer may order from another device). Only while the page is open.
    refetchInterval: (query) =>
      query.state.data?.some((order) => ACTIVE.includes(order.status)) ? 15_000 : 60_000,
  })
}

/** The order the bubble shows: the newest in progress, else one that just finished. */
export function orderToShow(
  orders: readonly OrderSummary[],
  dismissed: readonly string[],
  now: number = Date.now(),
): OrderSummary | undefined {
  const visible = orders.filter((order) => !dismissed.includes(order.public_id))
  return (
    visible.find((order) => ACTIVE.includes(order.status)) ??
    visible.find((order) => now - new Date(order.updated_at).getTime() < SHOW_FINISHED_FOR)
  )
}
