import type { TFunction } from 'i18next'

/** "Coupon SUMMER10" or "Points", in the customer's language. */
export function discountLabel(t: TFunction, discount: { source: string; code: string }): string {
  return discount.source === 'coupon'
    ? t('cart.coupon', { code: discount.code })
    : t('points.label')
}
