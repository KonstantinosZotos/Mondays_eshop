/**
 * The order's own page (/order/<tracking ID>): shown right after checkout, and
 * the link customers keep to follow their order. Step 7c adds live status
 * updates, the timeline and cancelling.
 */
import { ApiError, type Order } from '@mondays/api'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { ErrorState, LoadingState, NotFoundState } from '../../components/states'
import { formatPrice, toCents } from '../../lib/money'
import { useOrder } from './queries'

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
        <p role="status" className="mt-3 rounded-2xl bg-brand-50 p-3 font-semibold text-brand-800">
          {t(`order.status.${order.status}`, { store: order.store.name })}
        </p>
      </section>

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

      <p className="text-center">
        <Link to={`/${order.store.slug}`} className="font-semibold text-brand-700 underline">
          {t('cart.backToMenu')}
        </Link>
      </p>
    </main>
  )
}
