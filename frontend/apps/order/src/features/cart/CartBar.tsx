import { Dialog } from 'radix-ui'
import { useTranslation } from 'react-i18next'

import { formatPrice } from '../../lib/money'
import { CartPanel } from './CartPanel'
import { cartCount, cartSubtotal, useCart } from './cartStore'

/**
 * Phones: a bar at the bottom with the item count and total; tapping it opens
 * the cart as a sheet. (Large screens show the cart beside the menu instead.)
 */
export function CartBar({ storeSlug }: { storeSlug: string }) {
  const { t, i18n } = useTranslation()
  const cart = useCart()
  const count = cart.storeSlug === storeSlug ? cartCount(cart.lines) : 0
  if (count === 0) return null

  return (
    <Dialog.Root>
      <div className="fixed inset-x-0 bottom-0 z-20 p-4 lg:hidden">
        <Dialog.Trigger className="mx-auto flex w-full max-w-xl items-center justify-between rounded-2xl bg-brand-700 px-5 py-3 font-semibold text-white shadow-lg">
          <span>
            {t('cart.view')} · {t('cart.items', { count })}
          </span>
          <span>{formatPrice(cartSubtotal(cart.lines), cart.currency, i18n.language)}</span>
        </Dialog.Trigger>
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-40 flex max-h-[92dvh] flex-col rounded-t-3xl bg-white shadow-xl"
        >
          <Dialog.Title className="sr-only">{t('cart.title')}</Dialog.Title>
          <Dialog.Close
            aria-label={t('menu.close')}
            className="absolute top-4 right-4 grid size-9 place-items-center rounded-full bg-stone-100 text-xl text-stone-600"
          >
            ×
          </Dialog.Close>
          <CartPanel storeSlug={storeSlug} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
