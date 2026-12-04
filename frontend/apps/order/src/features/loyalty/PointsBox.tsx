/**
 * Points at checkout: what this order earns, the balance, and the switch to
 * pay part of the order with points. All numbers come from the server's quote.
 */
import type { PointsInfo } from '@mondays/api'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

export function PointsBox({
  points,
  usePoints,
  onUsePoints,
  money,
  loginNext,
}: {
  points: PointsInfo
  usePoints: boolean
  onUsePoints: (use: boolean) => void
  money: (price: string) => string
  loginNext: string
}) {
  const { t } = useTranslation()

  if (points.balance === null) {
    return (
      <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
        <Link
          to={`/account/login?next=${encodeURIComponent(loginNext)}`}
          className="font-semibold underline"
        >
          {t('account.login')}
        </Link>{' '}
        {t('points.loginToEarn', { count: points.will_earn })}
      </p>
    )
  }

  return (
    <div className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
      <p className="font-semibold">
        {t('points.willEarn', { count: points.will_earn })}
        {points.welcome_bonus > 0 && ` ${t('points.plusWelcome', { count: points.welcome_bonus })}`}
      </p>
      <p>
        {t('points.balance', { count: points.balance })}
        {points.redeem_from_amount !== null &&
          points.balance_value &&
          ` (${money(points.balance_value)})`}
      </p>
      {points.redeemable_points > 0 ? (
        <label className="flex cursor-pointer items-center gap-2 font-semibold">
          <input
            type="checkbox"
            role="switch"
            checked={usePoints}
            onChange={(e) => onUsePoints(e.target.checked)}
            className="size-4"
          />
          {t('points.use', {
            count: points.redeemable_points,
            amount: money(points.redeemable_amount),
          })}
        </label>
      ) : (
        // null: points can only be collected for now, so nothing to explain
        points.redeem_from_amount !== null && (
          <p className="text-amber-800">
            {points.balance < points.min_points_to_redeem
              ? t('points.minimum', { count: points.min_points_to_redeem })
              : t('points.fromAmount', { amount: money(points.redeem_from_amount) })}
          </p>
        )
      )}
    </div>
  )
}
