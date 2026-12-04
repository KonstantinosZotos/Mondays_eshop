import type { TFunction } from 'i18next'

/** "Coupon SUMMER10", "Points" or the card's reward ("Coffee card: Freddo Espresso"). */
export function discountLabel(
  t: TFunction,
  discount: { source: string; code: string; description: string },
): string {
  if (discount.source === 'coupon') return t('cart.coupon', { code: discount.code })
  if (discount.source === 'stamp_reward') return discount.description
  return t('points.label')
}
