/**
 * "Out of stock today" switches for products and options. Marked items come
 * back by themselves when the store closes (the server sets "until closing").
 */
import { unwrap } from '@mondays/api'
import { formatTime } from '@mondays/web'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router'

import { Spinner } from '../../components/Spinner'
import { api } from '../../lib/api'
import { T } from '../../texts'

type Kind = 'products' | 'modifiers'

export function StockPage() {
  const { slug = '' } = useParams()
  const queryClient = useQueryClient()
  const stock = useQuery({
    queryKey: ['stock', slug],
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET('/api/v1/portal/stores/{slug}/stock/', {
          params: { path: { slug } },
          signal,
        }),
      ),
  })
  const toggle = useMutation({
    mutationFn: async ({ kind, id, available }: { kind: Kind; id: number; available: boolean }) => {
      const body = { available }
      if (kind === 'products') {
        await api.POST('/api/v1/portal/stores/{slug}/stock/products/{product_id}/', {
          params: { path: { slug, product_id: id } },
          body,
        })
      } else {
        await api.POST('/api/v1/portal/stores/{slug}/stock/modifiers/{modifier_id}/', {
          params: { path: { slug, modifier_id: id } },
          body,
        })
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['stock', slug] }),
  })

  if (stock.isPending) return <Spinner />
  if (!stock.data) return <p className="p-4">{T.error}</p>

  const sections: { kind: Kind; title: string }[] = [
    { kind: 'products', title: T.products },
    { kind: 'modifiers', title: T.options },
  ]
  return (
    <main className="mx-auto max-w-4xl space-y-6 p-4">
      <p className="text-stone-600">{T.stockHint}</p>
      {sections.map(({ kind, title }) => (
        <section key={kind} aria-label={title}>
          <h2 className="mb-2 text-xl font-bold">{title}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {stock.data[kind].map((section) => (
              <div key={section.name} className="rounded-2xl bg-white p-4 shadow-sm">
                <h3 className="mb-2 font-bold text-cocoa-600">{section.name}</h3>
                <ul className="divide-y divide-stone-100">
                  {section.items.map((item) => {
                    const available = item.unavailable_until === null
                    return (
                      <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                        <span className={available ? '' : 'text-stone-400 line-through'}>
                          {item.name}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={available}
                          aria-label={item.name}
                          disabled={toggle.isPending}
                          onClick={() =>
                            toggle.mutate({ kind, id: item.id, available: !available })
                          }
                          className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${
                            available ? 'bg-brand-100 text-brand-800' : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {available
                            ? T.available
                            : T.outOfStockUntil(formatTime(item.unavailable_until!, 'el'))}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ))}
    </main>
  )
}
