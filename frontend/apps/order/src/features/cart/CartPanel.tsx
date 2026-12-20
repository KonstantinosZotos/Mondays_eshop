/**
 * The cart: lines with quantities, the server's totals, the delivery fee and
 * how far the cart is from the delivery minimum. Shown beside the menu on
 * large screens and as a bottom sheet on phones.
 *
 * Priced by the same calculation as checkout (POST /orders/quote/, without a
 * coupon code), so the automatic discount and a full stamp card's reward show
 * here too, and the cart and checkout always agree.
 */
import type { components } from '@mondays/api'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { formatPrice, toCents } from '@mondays/web'
import { type Fulfilment, useOrderSetup } from '../stores/orderSetup'
import { type CartLine, cartSubtotal, MAX_QUANTITY, useCart } from './cartStore'
import { useCheckoutQuote, useCouponCode } from '../checkout/coupon'
import { discountLabel } from '../loyalty/discountLabel'

type QuotedLine = components['schemas']['QuotedLine']

export function CartPanel({ storeSlug }: { storeSlug: string }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const cart = useCart()
  const setup = useOrderSetup()
  const fulfilment: Fulfilment =
    setup.storeSlug === storeSlug && setup.fulfilment ? setup.fulfilment : 'pickup'
  const lines = cart.storeSlug === storeSlug ? cart.lines : []
  const quote = useCheckoutQuote(storeSlug, fulfilment, lines, '')
  const couponCode = useCouponCode((state) => state.code)
  const money = (cents: number) => formatPrice(cents, cart.currency, i18n.language)

  if (lines.length === 0) {
    return (
      <section aria-label={t('cart.title')} className="p-5">
        <h2 className="text-lg font-bold">{t('cart.title')}</h2>
        <p className="mt-2 text-sm text-stone-600">{t('cart.empty')}</p>
      </section>
    )
  }

  // The quote answers for the cart that was sent; while a newer one loads,
  // only trust lines that still match (same product and quantity).
  const quoted = (line: CartLine, index: number): QuotedLine | undefined => {
    const candidate = quote.data?.lines[index]
    return candidate?.product_id === line.productId && candidate.quantity === line.quantity
      ? candidate
      : undefined
  }
  const data = quote.data
  const amountToMinimum = data ? toCents(data.amount_to_minimum) : 0

  return (
    <section aria-label={t('cart.title')} className="flex max-h-full flex-col">
      <div className="p-5 pb-3">
        <h2 className="text-lg font-bold">{t('cart.title')}</h2>
        <p className="text-sm text-stone-600">
          {fulfilment === 'delivery' ? t('setup.delivery') : t('setup.pickup')}
        </p>
      </div>

      <ul className="flex-1 divide-y divide-stone-100 overflow-y-auto px-5">
        {lines.map((line, index) => {
          const q = quoted(line, index)
          const unavailable = Boolean(q?.error_code)
          return (
            <li key={line.key} className="py-3">
              <div className="flex justify-between gap-3">
                <div className="min-w-0">
                  <p
                    className={`font-semibold ${unavailable ? 'text-stone-400 line-through' : ''}`}
                  >
                    {line.name}
                  </p>
                  {line.summary && <p className="text-sm text-stone-500">{line.summary}</p>}
                  {line.notes && (
                    <p className="text-sm wrap-anywhere text-stone-600 italic">«{line.notes}»</p>
                  )}
                </div>
                {!unavailable && (
                  <p className="shrink-0 font-semibold">
                    {money(q?.total ? toCents(q.total) : line.unitPrice * line.quantity)}
                  </p>
                )}
              </div>
              {unavailable ? (
                <div className="mt-1 flex items-center justify-between gap-3">
                  <p role="alert" className="text-sm text-red-700">
                    {q?.error_message}
                  </p>
                  <button
                    type="button"
                    onClick={() => cart.removeLine(line.key)}
                    className="shrink-0 text-sm font-semibold text-brand-700 underline"
                  >
                    {t('cart.remove')}
                  </button>
                </div>
              ) : (
                <LineQuantity line={line} name={line.name} />
              )}
            </li>
          )
        })}
      </ul>

      <div className="space-y-2 border-t border-stone-100 p-5 text-sm">
        <Row
          label={t('cart.subtotal')}
          value={money(data ? toCents(data.subtotal) : cartSubtotal(lines))}
        />
        {fulfilment === 'delivery' && data && (
          <Row label={t('cart.deliveryFee')} value={money(toCents(data.delivery_fee))} />
        )}
        {data?.discounts.map((discount) => (
          <Row
            key={`${discount.source}-${discount.description}`}
            label={discountLabel(t, discount)}
            value={`−${money(toCents(discount.amount))}`}
            highlight
          />
        ))}
        {data && <Row label={t('cart.total')} value={money(toCents(data.total))} strong />}

        {fulfilment === 'delivery' && amountToMinimum > 0 && data && (
          <div className="pt-1">
            <p className="text-amber-800">
              {t('cart.toMinimum', {
                amount: money(amountToMinimum),
                minimum: money(toCents(data.min_order_for_delivery)),
              })}
            </p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-200">
              <div
                className="h-full rounded-full bg-brand-500"
                style={{
                  // how much of the minimum the cart reaches, after its discounts
                  width: `${Math.min(100, (1 - amountToMinimum / toCents(data.min_order_for_delivery)) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}
        {data?.problems.includes('store_not_open') && (
          <p className="font-semibold text-red-700">{t('cart.storeNotOpen')}</p>
        )}
        {data?.problems.includes('fulfilment_unavailable') && (
          <p className="text-amber-800">
            {fulfilment === 'delivery'
              ? t('cart.deliveryUnavailable')
              : t('cart.pickupUnavailable')}
          </p>
        )}
        {quote.isError && <p className="text-red-700">{t('app.error')}</p>}
        {couponCode && (
          <p className="text-brand-700">{t('cart.couponAtCheckout', { code: couponCode })}</p>
        )}

        <button
          type="button"
          disabled={!data?.can_checkout || quote.isFetching}
          onClick={() => void navigate(`/${storeSlug}/checkout`)}
          className="mt-2 w-full rounded-full bg-brand-700 py-3 text-base font-semibold text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
        >
          {fulfilment === 'delivery' && amountToMinimum > 0 && data
            ? t('cart.belowMinimum', {
                amount: money(amountToMinimum),
                minimum: money(toCents(data.min_order_for_delivery)),
              })
            : t('cart.checkout')}
        </button>
      </div>
    </section>
  )
}

function Row({
  label,
  value,
  strong,
  highlight,
}: {
  label: string
  value: string
  strong?: boolean
  highlight?: boolean
}) {
  return (
    <div
      className={`flex justify-between ${strong ? 'text-base font-bold' : ''} ${highlight ? 'text-brand-700' : ''}`}
    >
      <span>{label}</span>
      <span>{value}</span>
    </div>
  )
}

function LineQuantity({ line, name }: { line: CartLine; name: string }) {
  const { t } = useTranslation()
  const setQuantity = useCart((state) => state.setQuantity)
  const button =
    'grid size-7 place-items-center rounded-full bg-stone-100 font-bold hover:bg-stone-200 disabled:opacity-40'
  return (
    <div
      role="group"
      aria-label={t('cart.quantityOf', { name })}
      className="mt-2 flex items-center gap-2"
    >
      <button
        type="button"
        aria-label={line.quantity === 1 ? t('cart.remove') : t('menu.decrease')}
        onClick={() => setQuantity(line.key, line.quantity - 1)}
        className={button}
      >
        −
      </button>
      <span className="w-5 text-center text-sm font-semibold">{line.quantity}</span>
      <button
        type="button"
        aria-label={t('menu.increase')}
        disabled={line.quantity >= MAX_QUANTITY}
        onClick={() => setQuantity(line.key, line.quantity + 1)}
        className={button}
      >
        +
      </button>
    </div>
  )
}
