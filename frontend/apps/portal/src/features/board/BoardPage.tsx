import type { PortalAction, PortalOrder } from '@mondays/api'
import { formatDateTime } from '@mondays/web'
import { useOutletContext, useParams } from 'react-router'

import { usePrint } from '../printing/context'
import { T } from '../../texts'
import { useNow } from './hooks'
import { OrderCard } from './OrderCard'
import { useBoard, useOrderAction } from './queries'

const FINISHED = ['completed', 'rejected', 'not_responded', 'cancelled']

/** New orders, orders being prepared, orders ready or on their way, and today's finished ones. */
export function BoardPage() {
  const { slug = '' } = useParams()
  const { autoPrint } = useOutletContext<{ autoPrint: boolean }>()
  const board = useBoard(slug).data! // loaded by StoreLayout
  const action = useOrderAction(slug)
  const print = usePrint()
  const now = useNow(board.clockOffset)
  const store = board.store

  const columns: { title: string; orders: PortalOrder[] }[] = [
    { title: T.newOrders, orders: board.orders.filter((o) => o.status === 'pending').reverse() }, // oldest first
    { title: T.preparing, orders: board.orders.filter((o) => o.status === 'accepted') },
    {
      title: T.readyOrOnTheWay,
      orders: board.orders.filter((o) => ['ready', 'out_for_delivery'].includes(o.status)),
    },
  ]
  const finished = board.orders.filter((o) => FINISHED.includes(o.status))

  function act(
    order: PortalOrder,
    name: PortalAction,
    extra?: { minutes?: number; reason?: string },
  ) {
    action.mutate(
      { publicId: order.public_id, action: name, ...extra },
      {
        onSuccess: (updated) => {
          if (name === 'accept' && autoPrint) print({ order: updated, storeName: store.name })
        },
      },
    )
  }

  return (
    <main className="p-4">
      {action.isError && (
        <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-red-800">
          {T.error}
        </p>
      )}
      {/* Lines between the columns: vertical side by side, horizontal when stacked. */}
      <div className="grid divide-y divide-stone-300 lg:min-h-[60vh] lg:grid-cols-3 lg:divide-x lg:divide-y-0">
        {columns.map((column) => (
          <section
            key={column.title}
            aria-label={column.title}
            className="py-4 first:pt-0 last:pb-0 lg:px-4 lg:py-0 lg:first:pl-0 lg:last:pr-0"
          >
            <h2 className="mb-2 text-lg font-bold">
              {column.title} <span className="text-stone-500">({column.orders.length})</span>
            </h2>
            <div className="space-y-3">
              {column.orders.length === 0 && <p className="text-stone-500">{T.noOrders}</p>}
              {column.orders.map((order) => (
                <OrderCard
                  key={order.public_id}
                  order={order}
                  now={now}
                  defaultMinutes={
                    order.fulfilment === 'delivery'
                      ? store.default_delivery_minutes
                      : store.default_pickup_minutes
                  }
                  busy={action.isPending}
                  onAction={(name, extra) => act(order, name, extra)}
                  onPrint={() => print({ order, storeName: store.name })}
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      {finished.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-lg font-bold">
            {T.finishedToday} ({finished.length})
          </summary>
          <ul className="mt-2 divide-y divide-stone-200 rounded-2xl bg-white">
            {finished.map((order) => (
              <li key={order.public_id} className="flex flex-wrap gap-x-4 px-4 py-2 text-sm">
                <span className="font-bold">#{order.number}</span>
                <span>{T.status[order.status]}</span>
                <span>{order.customer_name}</span>
                {order.status === 'cancelled' && order.pos?.status === 'sent' && (
                  <span className="font-semibold text-red-700">{T.posCancelToo}</span>
                )}
                <time dateTime={order.placed_at} className="ml-auto text-stone-600">
                  {formatDateTime(order.placed_at, 'el')}
                </time>
                <button
                  type="button"
                  onClick={() => print({ order, storeName: store.name })}
                  className="underline"
                >
                  🖨 {T.print}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </main>
  )
}
