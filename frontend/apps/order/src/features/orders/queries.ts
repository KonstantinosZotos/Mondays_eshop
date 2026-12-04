import { type Order, unwrap } from '@mondays/api'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '../../lib/api'

/** Statuses where something can still happen: the page keeps checking. */
const ACTIVE: Order['status'][] = ['pending', 'accepted', 'ready', 'out_for_delivery']

/**
 * An order by its tracking ID. While it's active the page asks again every
 * 10 seconds, so customers see the store's answer without reloading.
 * (Step 8 can push updates instantly; polling is simple and enough for now.)
 */
export function useOrder(publicId: string) {
  return useQuery({
    queryKey: ['order', publicId],
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET('/api/v1/orders/{public_id}/', {
          params: { path: { public_id: publicId } },
          signal,
        }),
      ),
    refetchInterval: (query) =>
      query.state.data && ACTIVE.includes(query.state.data.status) ? 10_000 : false,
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
