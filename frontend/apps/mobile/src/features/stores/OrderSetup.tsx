/**
 * How the customer orders: delivery to an address, or pickup from a store.
 * The menu, the cart and checkout all read it.
 *
 * It lives in React state at the top of the app, not in a store screens
 * subscribe to: the phone pauses ("freezes") screens under another screen, and
 * a paused screen can miss a subscription's change; React state is always
 * delivered when the screen comes back. It's also saved on the phone, so
 * returning customers go straight to the menu.
 */
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react'

import type { PickedAddress } from '../../lib/places'
import { persisted } from '../../lib/persisted'

export type Fulfilment = 'delivery' | 'pickup'

export interface Setup {
  fulfilment: Fulfilment
  storeSlug: string
  address: PickedAddress | null // delivery only
}

/** The setup as saved on the phone (JSON), loaded behind the splash screen. */
export const savedSetup = persisted('mondays.setup')

function readSaved(): Setup | null {
  try {
    const setup = JSON.parse(savedSetup.get() ?? 'null') as Setup | null
    return setup?.storeSlug ? setup : null
  } catch {
    return null // saved by an older version in another shape: ask again
  }
}

interface OrderSetupApi {
  setup: Setup | null
  choose: (setup: Setup) => void
}

const OrderSetupContext = createContext<OrderSetupApi | null>(null)

export function OrderSetupProvider({ children }: { children: ReactNode }) {
  const [setup, setSetup] = useState(readSaved)
  const choose = useCallback((next: Setup) => {
    setSetup(next)
    savedSetup.set(JSON.stringify(next))
  }, [])
  const value = useMemo(() => ({ setup, choose }), [setup, choose])
  return <OrderSetupContext.Provider value={value}>{children}</OrderSetupContext.Provider>
}

export function useOrderSetup(): OrderSetupApi {
  const value = useContext(OrderSetupContext)
  if (!value) throw new Error('useOrderSetup must be used inside <OrderSetupProvider>')
  return value
}
