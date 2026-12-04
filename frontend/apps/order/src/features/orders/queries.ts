import { unwrap } from '@mondays/api'
import { useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'

/** An order by its tracking ID. */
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
  })
}
