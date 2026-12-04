/**
 * A floating "your order" bar on every page except the order's own page:
 * the status in a few words and the promised time. Tapping it opens the
 * order; ✕ hides it for that order.
 */
import type { OrderSummary } from '@mondays/api'
import { formatTime } from '@mondays/web'
import { useTranslation } from 'react-i18next'
import { Link, useMatch } from 'react-router'

import { cartCount, useCart } from '../cart/cartStore'
import { ACTIVE } from './queries'
import { orderToShow, useRecentOrderIds, useRecentOrders } from './recentOrders'

const BAD_ENDINGS: OrderSummary['status'][] = ['rejected', 'not_responded', 'cancelled']

export function OrderBubble() {
  const { t } = useTranslation()
  const onOrderPage = useMatch('/order/:publicId')
  const menuPage = useMatch('/:storeSlug')
  const cart = useCart()
  const recent = useRecentOrders()
  const { dismissed, dismiss } = useRecentOrderIds()

  const order = orderToShow(recent.data ?? [], dismissed)
  if (onOrderPage || !order) return null

  // On phones the menu's cart bar is at the bottom too: sit above it.
  const cartBarShown =
    menuPage && cart.storeSlug === menuPage.params.storeSlug && cartCount(cart.lines) > 0
  const colours = BAD_ENDINGS.includes(order.status)
    ? 'bg-red-700 text-white'
    : 'bg-cocoa-600 text-white'

  return (
    <div
      className={`fixed inset-x-4 z-20 mx-auto max-w-md lg:right-auto lg:bottom-4 lg:left-4 lg:mx-0 ${cartBarShown ? 'bottom-24' : 'bottom-4'}`}
    >
      <div className={`flex items-center gap-2 rounded-2xl py-2 pr-2 pl-4 shadow-lg ${colours}`}>
        {ACTIVE.includes(order.status) && (
          <span className="relative flex size-2.5 shrink-0" aria-hidden>
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-white/70" />
            <span className="relative inline-flex size-2.5 rounded-full bg-white" />
          </span>
        )}
        <Link to={`/order/${order.public_id}`} className="min-w-0 flex-1 py-1" aria-live="polite">
          <span className="block text-xs font-semibold opacity-80">
            {t('bubble.label', { number: order.number })}
          </span>
          <span className="block truncate font-semibold">
            <BubbleText order={order} />
          </span>
        </Link>
        <button
          type="button"
          onClick={() => dismiss(order.public_id)}
          aria-label={t('bubble.hide')}
          className="grid size-9 shrink-0 place-items-center rounded-full text-xl hover:bg-white/15"
        >
          ×
        </button>
      </div>
    </div>
  )
}

function BubbleText({ order }: { order: OrderSummary }) {
  const { t, i18n } = useTranslation()
  const time = order.estimated_at ? formatTime(order.estimated_at, i18n.language) : null

  if (order.status === 'accepted' && time) {
    return t(`bubble.accepted_${order.fulfilment}`, { time })
  }
  if (order.status === 'out_for_delivery' && !time) return t('myOrders.status.out_for_delivery')
  return t(`bubble.${order.status}`, { time })
}
