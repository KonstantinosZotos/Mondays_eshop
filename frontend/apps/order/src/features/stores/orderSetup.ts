/**
 * How the customer orders: delivery to an address, or pickup from a store.
 * Remembered in the browser, so returning customers go straight to the menu.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import type { PickedAddress } from '../../lib/places'
import { useCart } from '../cart/cartStore'

export type Fulfilment = 'delivery' | 'pickup'

interface OrderSetupState {
  fulfilment: Fulfilment | null
  storeSlug: string | null
  address: PickedAddress | null // delivery only
  choose: (choice: { fulfilment: Fulfilment; storeSlug: string; address?: PickedAddress }) => void
}

export const useOrderSetup = create<OrderSetupState>()(
  persist(
    (set) => ({
      fulfilment: null,
      storeSlug: null,
      address: null,
      choose: ({ fulfilment, storeSlug, address }) => {
        set({ fulfilment, storeSlug, address: address ?? null })
        // Keep the cart: the new store's prices and availability are checked by
        // the cart quote, which flags anything the new store doesn't sell.
        useCart.getState().moveToStore(storeSlug)
      },
    }),
    { name: 'mondays.setup', version: 1 },
  ),
)
