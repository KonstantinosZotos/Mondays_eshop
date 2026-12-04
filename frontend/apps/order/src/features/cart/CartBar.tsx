import { useTranslation } from 'react-i18next'

import { formatPrice } from '../../lib/money'
import { cartCount, cartSubtotal, useCart } from './cartStore'

/**
 * A bar at the bottom of the screen with the cart's item count and total.
 * The full cart (edit, delivery fee, minimum order) comes in step 6b.
 */
export function CartBar({ storeSlug }: { storeSlug: string }) {
  const { t, i18n } = useTranslation()
  const cart = useCart()
  const count = cart.storeSlug === storeSlug ? cartCount(cart.lines) : 0
  if (count === 0) return null

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 p-4">
      <div
        aria-live="polite"
        className="mx-auto flex max-w-xl items-center justify-between rounded-2xl bg-brand-700 px-5 py-3 font-semibold text-white shadow-lg"
      >
        <span>
          {t('cart.view')} · {t('cart.items', { count })}
        </span>
        <span>{formatPrice(cartSubtotal(cart.lines), cart.currency, i18n.language)}</span>
      </div>
    </div>
  )
}
