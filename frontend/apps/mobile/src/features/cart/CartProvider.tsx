/**
 * The cart for every screen, in React state at the top of the app (screens
 * paused under the product screen still get the change), saved on the phone
 * with AsyncStorage after each change so it survives closing the app.
 * (Not the encrypted store: it's not secret, and a big cart could pass that
 * store's size limit.)
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, type ReactNode, useContext, useEffect, useMemo, useReducer } from 'react'

import { type Cart, type CartAction, cartReducer, EMPTY_CART } from './cart'

const KEY = 'mondays.cart'
let saved: Cart = EMPTY_CART

/** At start-up, behind the splash screen. */
export async function loadSavedCart(): Promise<void> {
  try {
    const json = await AsyncStorage.getItem(KEY)
    const cart = json ? (JSON.parse(json) as Cart) : null
    saved = Array.isArray(cart?.lines) ? cart : EMPTY_CART
  } catch {
    saved = EMPTY_CART // unreadable: start with an empty cart
  }
}

const CartContext = createContext<{ cart: Cart; dispatch: (action: CartAction) => void } | null>(
  null,
)

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, dispatch] = useReducer(cartReducer, saved)
  useEffect(() => {
    void AsyncStorage.setItem(KEY, JSON.stringify(cart))
  }, [cart])
  const value = useMemo(() => ({ cart, dispatch }), [cart])
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const value = useContext(CartContext)
  if (!value) throw new Error('useCart must be used inside <CartProvider>')
  return value
}
