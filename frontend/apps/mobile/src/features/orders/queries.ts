import { type Order, unwrap } from '@mondays/api'
import {
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { api } from '../../lib/api'

/** Statuses where something can still happen: the screen keeps checking. */
export const ACTIVE: Order['status'][] = ['pending', 'accepted', 'ready', 'out_for_delivery']

/**
 * An order by its tracking ID. While it's active the screen asks again every
 * 10 seconds, so customers see the store's answer without doing anything.
 * (Notifications come in phase 4.)
 */
export function orderQuery(publicId: string) {
  return queryOptions({
    queryKey: ['order', publicId],
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/orders/{public_id}/', { params: { path: { public_id: publicId } } }),
      ),
  })
}

export function useOrder(publicId: string) {
  return useQuery({
    ...orderQuery(publicId),
    refetchInterval: (query) =>
      query.state.data && ACTIVE.includes(query.state.data.status) ? 10_000 : false,
  })
}

/**
 * The customer's orders, newest first, 10 at a time: scrolling to the end
 * loads the next 10. Checked again every 30 s while one is still active.
 */
export function useMyOrders() {
  return useInfiniteQuery({
    queryKey: ['my-orders'],
    queryFn: async ({ pageParam }) =>
      unwrap(await api.GET('/api/v1/orders/mine/', { params: { query: { page: pageParam } } })),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    refetchInterval: (query) =>
      query.state.data?.pages.some((page) => page.results.some((o) => ACTIVE.includes(o.status)))
        ? 30_000
        : false,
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
