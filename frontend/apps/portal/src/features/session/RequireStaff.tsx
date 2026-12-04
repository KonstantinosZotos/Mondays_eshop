import { Navigate, Outlet } from 'react-router'

import { Spinner } from '../../components/Spinner'
import { T } from '../../texts'
import { logoutAndRestart, useMyStores, useSession } from './queries'

/** Every page except login: logged in, and working in at least one store. */
export function RequireStaff() {
  const session = useSession()
  const stores = useMyStores()

  if (session.isPending) return <Spinner />
  if (session.data?.type !== 'authenticated') return <Navigate to="/login" replace />
  if (stores.isPending) return <Spinner />
  if (stores.data?.length === 0) {
    return (
      <main className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-stone-700">{T.noStores}</p>
        <button
          type="button"
          onClick={() => void logoutAndRestart()}
          className="mt-4 font-semibold text-brand-700 underline"
        >
          {T.logout}
        </button>
      </main>
    )
  }
  return <Outlet />
}
