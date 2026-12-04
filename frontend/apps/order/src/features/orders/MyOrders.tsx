/**
 * "My orders" on the account page: the 2 latest orders, with "order again".
 * "All orders" opens the full list, 10 per page.
 */
import type { OrderSummary } from '@mondays/api'
import { formatDateTime, formatPrice, toCents } from '@mondays/web'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ErrorState, LoadingState } from '../../components/states'
import { ACTIVE, useMyOrders } from './queries'
import { useStartReorder } from './useReorder'

const PAGE_SIZE = 10
const LATEST = 2

export function MyOrders() {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const [showAll, setShowAll] = useState(false)
  const orders = useMyOrders(page)

  if (orders.isPending) return <LoadingState />
  if (orders.isError) return <ErrorState onRetry={() => void orders.refetch()} />
  const { results, count } = orders.data
  if (count === 0) return <p className="text-sm text-stone-600">{t('myOrders.empty')}</p>

  const visible = showAll ? results : results.slice(0, LATEST)

  return (
    <>
      <ul className="space-y-3">
        {visible.map((order) => (
          <OrderRow key={order.public_id} order={order} />
        ))}
      </ul>
      {count > LATEST && (
        <button
          type="button"
          onClick={() => {
            setShowAll(!showAll)
            setPage(1)
          }}
          className="mt-4 text-sm font-semibold text-brand-700 underline"
        >
          {showAll ? t('myOrders.showLatest') : t('myOrders.showAll', { count })}
        </button>
      )}
      {showAll && count > PAGE_SIZE && (
        <div className="mt-4 flex justify-between text-sm font-semibold text-brand-700">
          <button
            type="button"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
            className="underline disabled:invisible"
          >
            ← {t('myOrders.newer')}
          </button>
          <button
            type="button"
            disabled={page * PAGE_SIZE >= count}
            onClick={() => setPage(page + 1)}
            className="underline disabled:invisible"
          >
            {t('myOrders.older')} →
          </button>
        </div>
      )}
    </>
  )
}

function OrderRow({ order }: { order: OrderSummary }) {
  const { t, i18n } = useTranslation()
  const startReorder = useStartReorder()
  const active = ACTIVE.includes(order.status)

  return (
    <li className="rounded-2xl p-4 ring-1 ring-stone-200">
      <Link to={`/order/${order.public_id}`} className="block">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">
            #{order.number} · {order.store_name}
          </p>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${active ? 'bg-brand-100 text-brand-800' : 'bg-stone-100 text-stone-700'}`}
          >
            {t(`myOrders.status.${order.status}`)}
          </span>
        </div>
        <p className="text-sm text-stone-600">
          {formatDateTime(order.placed_at, i18n.language)} ·{' '}
          {formatPrice(toCents(order.total), order.currency, i18n.language)}
        </p>
        <p className="mt-1 line-clamp-2 text-sm text-stone-600">{order.item_names.join(', ')}</p>
      </Link>
      {!active && (
        <button
          type="button"
          onClick={() => startReorder(order)}
          className="mt-2 text-sm font-semibold text-brand-700 underline"
        >
          {t('reorder.button')}
        </button>
      )}
    </li>
  )
}
