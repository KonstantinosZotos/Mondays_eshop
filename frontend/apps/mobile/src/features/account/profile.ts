import { unwrap } from '@mondays/api'
import { useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { useSession } from './session'

/** The customer's details (name, phone, email), when logged in. */
export function useProfile() {
  const { session } = useSession()
  return useQuery({
    queryKey: ['profile'],
    queryFn: async () => unwrap(await api.GET('/api/v1/accounts/me/')),
    enabled: session.status === 'authenticated',
  })
}
