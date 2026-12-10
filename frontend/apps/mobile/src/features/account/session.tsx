/**
 * Who is logged in, for every screen.
 *
 * At start-up, if the phone kept a login token, we ask allauth whether it is
 * still valid. Login, signup and verification screens report their result
 * with `apply()`. Logging out forgets the token (see lib/session.ts).
 */
import type { AuthOutcome, AuthUser } from '@mondays/web'
import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'

import { auth } from '../../lib/api'
import { logPushError, registerPushToken, unregisterPushToken } from '../../lib/push'
import { sessionToken } from '../../lib/session'

export type Session =
  { status: 'loading' } | { status: 'anonymous' } | { status: 'authenticated'; user: AuthUser }

interface SessionApi {
  session: Session
  /** Use the answer of login / signup / verification. */
  apply: (outcome: AuthOutcome) => void
  logout: () => Promise<void>
}

const SessionContext = createContext<SessionApi | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session>(() =>
    sessionToken.get() ? { status: 'loading' } : { status: 'anonymous' },
  )

  const apply = useCallback((outcome: AuthOutcome) => {
    // "pending" (e.g. the email code is still to be typed) is not logged in yet.
    setSession(
      outcome.type === 'authenticated'
        ? { status: 'authenticated', user: outcome.user }
        : { status: 'anonymous' },
    )
  }, [])

  useEffect(() => {
    if (!sessionToken.get()) return
    auth.getSession().then(apply, () => setSession({ status: 'anonymous' })) // offline: try at next launch
  }, [apply])

  // Logged in on a phone that allowed notifications: (re)send its token, which
  // can change, so the server always has the current one.
  const loggedIn = session.status === 'authenticated'
  useEffect(() => {
    if (loggedIn) void registerPushToken().catch(logPushError)
  }, [loggedIn])

  const logout = useCallback(async () => {
    try {
      await unregisterPushToken() // while still logged in
      await auth.logout()
    } finally {
      sessionToken.set(null)
      setSession({ status: 'anonymous' })
      queryClient.clear() // nothing of the previous customer stays on screen
    }
  }, [queryClient])

  const value = useMemo(() => ({ session, apply, logout }), [session, apply, logout])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionApi {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession must be used inside <SessionProvider>')
  return value
}
