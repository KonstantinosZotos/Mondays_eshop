/**
 * The store the customer orders from, for every screen.
 *
 * It lives in React state at the top of the app (like the login), not in a
 * store the screens subscribe to: while another screen is open on top (e.g.
 * "choose a store"), the phone pauses ("freezes") the screens underneath, and
 * a paused screen can miss a subscription's change. React state is always
 * delivered when the screen comes back. The choice is also saved on the
 * phone, for the next launch.
 */
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react'

import { savedStore } from './queries'

interface StoreChoice {
  slug: string | null
  choose: (slug: string) => void
}

const StoreChoiceContext = createContext<StoreChoice | null>(null)

export function StoreChoiceProvider({ children }: { children: ReactNode }) {
  const [slug, setSlug] = useState(savedStore.get) // loaded behind the splash screen
  const choose = useCallback((next: string) => {
    setSlug(next)
    savedStore.set(next)
  }, [])
  const value = useMemo(() => ({ slug, choose }), [slug, choose])
  return <StoreChoiceContext.Provider value={value}>{children}</StoreChoiceContext.Provider>
}

export function useStoreChoice(): StoreChoice {
  const value = useContext(StoreChoiceContext)
  if (!value) throw new Error('useStoreChoice must be used inside <StoreChoiceProvider>')
  return value
}
