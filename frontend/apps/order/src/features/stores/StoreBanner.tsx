import type { Store } from '@mondays/api'
import { useTranslation } from 'react-i18next'

import { formatTime } from '@mondays/web'

import { describeNextOpening } from './opening'

/**
 * Shown above the menu when the store can't take orders right now, or has
 * switched delivery or pickup off. (Both off counts as paused.)
 */
export function StoreBanner({ store }: { store: Store }) {
  const { t, i18n } = useTranslation()
  if (store.status === 'open') {
    if (store.offers_delivery && store.offers_pickup) return null
    return (
      <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm">
        <p className="font-semibold text-amber-900">
          {store.offers_delivery ? t('stores.pickupClosed') : t('stores.deliveryClosed')}
        </p>
      </div>
    )
  }

  const reason =
    store.status === 'paused'
      ? store.paused_until
        ? t('stores.pausedUntil', { time: formatTime(store.paused_until, i18n.language) })
        : t('stores.pausedBanner')
      : [
          t('stores.closedBanner'),
          store.next_opening_at && describeNextOpening(store.next_opening_at, t, i18n.language),
        ]
          .filter(Boolean)
          .join(' ')

  // Closed or paused: red, as in the app (ordering is not possible right now).
  return (
    <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm">
      <p className="font-semibold text-red-800">{reason}</p>
      <p className="text-red-700">{t('stores.browseOnly')}</p>
    </div>
  )
}

export function StatusBadge({ status }: { status: Store['status'] }) {
  const { t } = useTranslation()
  const styles = {
    open: 'bg-brand-100 text-brand-800',
    paused: 'bg-amber-100 text-amber-900',
    closed: 'bg-stone-200 text-stone-700',
  }
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${styles[status]}`}>
      {t(`stores.${status}`)}
    </span>
  )
}
