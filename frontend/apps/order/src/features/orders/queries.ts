import { type Order, unwrap } from '@mondays/api'
import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { api } from '../../lib/api'

/** Statuses where something can still happen: the page keeps checking. */
export const ACTIVE: Order['status'][] = ['pending', 'accepted', 'ready', 'out_for_delivery']

/** An order by its tracking ID (shared by the order page and "order again"). */
export function orderQuery(publicId: string) {
  return queryOptions({
    queryKey: ['order', publicId],
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET('/api/v1/orders/{public_id}/', {
          params: { path: { public_id: publicId } },
          signal,
        }),
      ),
  })
}

/**
 * The order page's order. While it's active the page asks again every 10
 * seconds, so customers see the store's answer without reloading.
 */
export function useOrder(publicId: string) {
  return useQuery({
    ...orderQuery(publicId),
    refetchInterval: (query) =>
      query.state.data && ACTIVE.includes(query.state.data.status) ? 10_000 : false,
  })
}

/** The logged-in customer's orders, 10 per page ("My orders" on the account page). */
export function useMyOrders(page: number) {
  return useQuery({
    queryKey: ['my-orders', page],
    queryFn: async ({ signal }) =>
      unwrap(await api.GET('/api/v1/orders/mine/', { params: { query: { page } }, signal })),
    placeholderData: keepPreviousData, // keep showing the old page while the next loads
  })
}

export function useCancelOrder(publicId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/api/v1/orders/{public_id}/cancel/', {
          params: { path: { public_id: publicId } },
        }),
      ),
    onSuccess: (order) => queryClient.setQueryData(['order', publicId], order),
  })
}
