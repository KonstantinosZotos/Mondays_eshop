import { unwrap } from '@mondays/api'
import type { AuthOutcome } from '@mondays/web'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { api, auth } from '../../lib/api'

export function useSession() {
  return useQuery({ queryKey: ['session'], queryFn: auth.getSession, staleTime: 5 * 60_000 })
}

export function useSetSession() {
  const queryClient = useQueryClient()
  return (outcome: AuthOutcome) => {
    queryClient.setQueryData(['session'], outcome)
    void queryClient.invalidateQueries({ queryKey: ['my-stores'] })
  }
}

/** The stores this user works in (all of them for HQ). */
export function useMyStores() {
  return useQuery({
    queryKey: ['my-stores'],
    queryFn: async ({ signal }) => unwrap(await api.GET('/api/v1/portal/stores/', { signal })),
    enabled: useSession().data?.type === 'authenticated',
  })
}

/** Log out and start again at the login page (clears everything held in memory). */
export async function logoutAndRestart(): Promise<void> {
  await auth.logout()
  window.location.assign('/login')
}
