import type { CheckoutQuote } from '@mondays/api'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useCouponCode } from './coupon'

/**
 * "Have a coupon?" in the checkout summary. The server decides whether it
 * applies: the quote returns the discount, or the reason it can't be used.
 */
export function CouponField({
  quote,
  money,
}: {
  quote: CheckoutQuote | undefined
  money: (price: string) => string
}) {
  const { t } = useTranslation()
  const { code, setCode, clear } = useCouponCode()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')

  if (code) {
    const discount = quote?.discounts.find((d) => d.source === 'coupon')
    const error = quote?.coupon_error
    return (
      <div className="rounded-xl bg-stone-50 p-3 text-sm ring-1 ring-stone-200">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold">
            {t('cart.coupon', { code })} {discount && <span className="text-brand-700">✓</span>}
          </span>
          <button
            type="button"
            onClick={clear}
            aria-label={t('checkout.removeCoupon')}
            className="grid size-7 place-items-center rounded-full text-lg text-stone-500 hover:bg-stone-200"
          >
            ×
          </button>
        </div>
        {discount && (
          <p className="text-brand-800">
            {t('checkout.couponSaves', { amount: money(discount.amount) })}
          </p>
        )}
        {error && (
          <p role="alert" className="text-red-700">
            {error.message}
          </p>
        )}
      </div>
    )
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-sm font-semibold text-brand-700 underline"
      >
        {t('checkout.haveCoupon')}
      </button>
    )
  }

  const apply = () => typed.trim() && setCode(typed)
  return (
    <div className="flex gap-2">
      <label htmlFor="coupon-code" className="sr-only">
        {t('checkout.couponCode')}
      </label>
      <input
        id="coupon-code"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => {
          // Inside the checkout form: Enter applies the coupon, it doesn't place the order.
          if (e.key === 'Enter') {
            e.preventDefault()
            apply()
          }
        }}
        placeholder={t('checkout.couponCode')}
        autoCapitalize="characters"
        autoComplete="off"
        className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-2 uppercase outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-200"
      />
      <button
        type="button"
        onClick={apply}
        className="rounded-xl px-4 py-2 font-semibold text-brand-700 ring-1 ring-brand-500 hover:bg-brand-50"
      >
        {t('checkout.applyCoupon')}
      </button>
    </div>
  )
}
