import { unwrap } from '@mondays/api'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'

/** The logged-in customer's points, member code, latest history and stamp cards. */
export function useMyPoints() {
  return useQuery({
    queryKey: ['my-points'],
    queryFn: async ({ signal }) => unwrap(await api.GET('/api/v1/loyalty/me/', { signal })),
  })
}

/** The whole points history, 10 per page ("All history" on the account page). */
export function useMyPointsHistory(page: number, enabled: boolean) {
  return useQuery({
    queryKey: ['my-points-history', page],
    queryFn: async ({ signal }) =>
      unwrap(await api.GET('/api/v1/loyalty/me/history/', { params: { query: { page } }, signal })),
    enabled,
    placeholderData: keepPreviousData,
  })
}

/** How the loyalty schemes work right now (public: shown to guests too). */
export function useLoyaltyInfo() {
  return useQuery({
    queryKey: ['loyalty-info'],
    queryFn: async ({ signal }) => unwrap(await api.GET('/api/v1/loyalty/program/', { signal })),
    staleTime: 5 * 60_000,
  })
}
