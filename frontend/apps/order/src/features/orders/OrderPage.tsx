/**
 * The order's own page (/order/<tracking ID>): shown right after checkout, and
 * the link customers keep to follow their order. Step 7c adds live status
 * updates, the timeline and cancelling.
 */
import { ApiError, type Order } from '@mondays/api'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { ErrorState, LoadingState, NotFoundState } from '../../components/states'
import { formatPrice, toCents } from '@mondays/web'
import { formatTime } from '@mondays/web'
import { ACTIVE, useCancelOrder, useOrder } from './queries'
import { useStartReorder } from './useReorder'
import { discountLabel } from '../loyalty/discountLabel'
import { GuestSignupAfterOrder } from '../loyalty/GuestStampCards'

export function OrderPage() {
  const { t } = useTranslation()
  const { publicId = '' } = useParams()
  const order = useOrder(publicId)

  if (order.isPending) return <LoadingState />
  if (order.error instanceof ApiError && order.error.status === 404) {
    return <NotFoundState message={t('order.notFound')} />
  }
  if (order.isError) return <ErrorState onRetry={() => void order.refetch()} />
  return <OrderDetails order={order.data} />
}

function OrderDetails({ order }: { order: Order }) {
  const { t, i18n } = useTranslation()
  const money = (price: string) => formatPrice(toCents(price), order.currency, i18n.language)
  const firstName = order.customer_name.split(' ')[0]

  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-8">
      <section className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-stone-200">
        <p className="text-sm font-semibold text-stone-500">
          {t('order.number', { number: order.number })}
        </p>
        <h1 className="mt-1 text-2xl font-bold">{t('order.thanks', { name: firstName })}</h1>
        <StatusCard order={order} />
        {order.points_earned > 0 && (
          <p className="mt-3 rounded-2xl bg-amber-50 p-3 font-semibold text-amber-900">
            {t('points.earned', { count: order.points_earned })}
          </p>
        )}
        {order.stamps_earned > 0 && (
          <p className="mt-3 rounded-2xl bg-brand-50 p-3 font-semibold text-brand-800">
            {t('stamps.earned', { count: order.stamps_earned })}
          </p>
        )}
      </section>

      {/* An order that collected stamps or points was already a member's. */}
      {order.stamps_earned === 0 && order.points_earned === 0 && (
        <GuestSignupAfterOrder next={`/order/${order.public_id}`} />
      )}

      <Timeline order={order} />

      <section
        aria-label={t('order.details')}
        className="space-y-3 rounded-3xl bg-white p-6 text-sm shadow-sm ring-1 ring-stone-200"
      >
        {order.fulfilment === 'delivery' ? (
          <p>
            <span className="font-semibold">{t('setup.delivery')}:</span> {order.delivery_street}{' '}
            {order.delivery_street_number}, {order.delivery_city} ·{' '}
            {t('account.floorShort', { floor: order.delivery_floor })} ·{' '}
            {order.delivery_doorbell_name}
          </p>
        ) : (
          <p>
            <span className="font-semibold">{t('setup.pickup')}:</span> {order.store.name},{' '}
            {order.store.address}
          </p>
        )}
        <p>
          <span className="font-semibold">{t('checkout.payment')}:</span>{' '}
          {t(`checkout.paymentMethods.${order.payment_method}`)}
        </p>
        <p>
          <span className="font-semibold">{t('order.storePhone')}:</span>{' '}
          <a href={`tel:${order.store.phone}`} className="text-brand-700 underline">
            {order.store.phone}
          </a>
        </p>
        {order.customer_notes && (
          <p>
            <span className="font-semibold">{t('checkout.notes')}:</span> {order.customer_notes}
          </p>
        )}
      </section>

      <section
        aria-label={t('cart.title')}
        className="rounded-3xl bg-white p-6 text-sm shadow-sm ring-1 ring-stone-200"
      >
        <ul className="divide-y divide-stone-100">
          {order.items.map((item, index) => (
            <li key={index} className="flex justify-between gap-3 py-2">
              <span>
                <span className="font-semibold">
                  {item.quantity} × {item.product_name}
                </span>
                {item.modifiers.length > 0 && (
                  <span className="block text-stone-500">
                    {item.modifiers
                      .map((m) =>
                        m.children.length
                          ? `${m.modifier_name} (${m.children.map((c) => c.modifier_name).join(', ')})`
                          : m.modifier_name,
                      )
                      .join(', ')}
                  </span>
                )}
                {item.notes && (
                  <span className="block wrap-anywhere text-stone-600 italic">«{item.notes}»</span>
                )}
              </span>
              <span>{money(item.line_total)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 space-y-1 border-t border-stone-100 pt-3">
          <div className="flex justify-between">
            <span>{t('cart.subtotal')}</span>
            <span>{money(order.subtotal)}</span>
          </div>
          {order.discounts.map((discount) => (
            <div
              key={`${discount.source}-${discount.description}`}
              className="flex justify-between text-brand-700"
            >
              <span>{discountLabel(t, discount)}</span>
              <span>−{money(discount.amount)}</span>
            </div>
          ))}
          {order.fulfilment === 'delivery' && (
            <div className="flex justify-between">
              <span>{t('cart.deliveryFee')}</span>
              <span>{money(order.delivery_fee)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold">
            <span>{t('cart.total')}</span>
            <span>{money(order.total)}</span>
          </div>
        </div>
      </section>

      {order.can_cancel && <CancelButton order={order} />}
      {!ACTIVE.includes(order.status) && <ReorderButton order={order} />}

      <p className="text-center">
        <Link to={`/${order.store.slug}`} className="font-semibold text-brand-700 underline">
          {t('cart.backToMenu')}
        </Link>
      </p>
    </main>
  )
}

const FINISHED_BADLY: Order['status'][] = ['rejected', 'not_responded', 'cancelled']

/** The current status in words, with the promised time once the store accepted. */
function StatusCard({ order }: { order: Order }) {
  const { t, i18n } = useTranslation()
  const time = (iso: string) => formatTime(iso, i18n.language)
  const bad = FINISHED_BADLY.includes(order.status)
  const showEstimate =
    order.estimated_at && ['accepted', 'ready', 'out_for_delivery'].includes(order.status)

  return (
    <div
      role="status"
      aria-live="polite"
      className={`mt-3 rounded-2xl p-4 font-semibold ${bad ? 'bg-red-50 text-red-800' : 'bg-brand-50 text-brand-800'}`}
    >
      <p>{t(`order.status.${order.status}`, { store: order.store.name })}</p>
      {showEstimate && order.estimated_at && (
        <p className="mt-1 text-2xl font-bold">
          {order.fulfilment === 'delivery'
            ? t('order.arrivesAround', { time: time(order.estimated_at) })
            : t('order.readyAround', { time: time(order.estimated_at) })}
        </p>
      )}
      {order.rejection_reason && (
        <p className="mt-1 font-normal">
          {t('order.reason')}: {order.rejection_reason}
        </p>
      )}
    </div>
  )
}

/** Each step with its time: placed, accepted, out for delivery... */
function Timeline({ order }: { order: Order }) {
  const { t, i18n } = useTranslation()
  const time = (iso: string) => formatTime(iso, i18n.language)

  return (
    <section
      aria-label={t('order.timeline')}
      className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200"
    >
      <h2 className="mb-3 font-bold">{t('order.timeline')}</h2>
      <ol className="space-y-2 border-l-2 border-brand-200 pl-4 text-sm">
        {order.events.map((event, index) => (
          <li key={index} className="relative">
            <span className="absolute top-1.5 -left-[1.4rem] size-2.5 rounded-full bg-brand-600" />
            <span className="mr-2 font-semibold tabular-nums">{time(event.created_at)}</span>
            {event.event_type === 'placed'
              ? t('order.events.placed')
              : event.event_type === 'estimate_changed' && event.estimated_at
                ? t('order.events.estimate_changed', { time: time(event.estimated_at) })
                : t(`order.events.${event.to_status}`)}
          </li>
        ))}
      </ol>
    </section>
  )
}

function ReorderButton({ order }: { order: Order }) {
  const { t } = useTranslation()
  const startReorder = useStartReorder()
  return (
    <div className="text-center">
      <button
        type="button"
        onClick={() => startReorder(order)}
        className="rounded-full bg-brand-700 px-6 py-3 font-semibold text-white hover:bg-brand-800"
      >
        {t('reorder.button')}
      </button>
    </div>
  )
}

function CancelButton({ order }: { order: Order }) {
  const { t } = useTranslation()
  const cancel = useCancelOrder(order.public_id)
  return (
    <div className="text-center">
      <button
        type="button"
        disabled={cancel.isPending}
        onClick={() => window.confirm(t('order.confirmCancel')) && cancel.mutate()}
        className="rounded-full px-5 py-2.5 font-semibold text-red-700 ring-1 ring-red-300 hover:bg-red-50 disabled:opacity-60"
      >
        {t('order.cancel')}
      </button>
      {cancel.isError && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {t('order.cancelFailed')}
        </p>
      )}
    </div>
  )
}
