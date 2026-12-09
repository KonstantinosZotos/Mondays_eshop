import { unwrap } from '@mondays/api'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { useSession } from '../account/session'

/** The customer's points, member code, latest history and stamp cards. */
export function useMyPoints() {
  const { session } = useSession()
  return useQuery({
    queryKey: ['my-points'],
    queryFn: async () => unwrap(await api.GET('/api/v1/loyalty/me/')),
    enabled: session.status === 'authenticated',
  })
}

/** The whole points history, 10 at a time ("Show more"). */
export function usePointsHistory(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['my-points-history'],
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET('/api/v1/loyalty/me/history/', { params: { query: { page: pageParam } } }),
      ),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    enabled,
  })
}

/** How the rewards work right now (public: shown to logged-out visitors too). */
export function useLoyaltyInfo() {
  return useQuery({
    queryKey: ['loyalty-info'],
    queryFn: async () => unwrap(await api.GET('/api/v1/loyalty/program/')),
    staleTime: 5 * 60_000,
  })
}
