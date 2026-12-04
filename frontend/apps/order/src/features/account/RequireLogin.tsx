import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'

import { LoadingState } from '../../components/states'
import { useSession } from './session'

/** Pages for logged-in customers: others are sent to login, then back here. */
export function RequireLogin({ children }: { children: ReactNode }) {
  const session = useSession()
  const location = useLocation()
  if (session.isPending) return <LoadingState />
  if (session.data?.type !== 'authenticated') {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/account/login?next=${next}`} replace />
  }
  return children
}
