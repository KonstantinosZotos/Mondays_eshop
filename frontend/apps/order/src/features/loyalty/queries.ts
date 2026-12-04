import { unwrap } from '@mondays/api'
import { useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'

/** The logged-in customer's points, member code and latest history. */
export function useMyPoints() {
  return useQuery({
    queryKey: ['my-points'],
    queryFn: async ({ signal }) => unwrap(await api.GET('/api/v1/loyalty/me/', { signal })),
  })
}
