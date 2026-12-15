/**
 * Out-of-stock switches for products and options. Pressing an available item
 * asks how long: until closing (it comes back by itself) or until staff turn
 * it back on. Pressing an out-of-stock item makes it available at once.
 * The search box at the top filters both lists as you type.
 */
import { type StockItem, type StockSection, unwrap } from '@mondays/api'
import { formatTime, matchesSearch } from '@mondays/web'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useParams } from 'react-router'

import { Spinner } from '../../components/Spinner'
import { api } from '../../lib/api'
import { T } from '../../texts'

type Kind = 'products' | 'modifiers'
type Until = 'closing' | 'reactivated'

export function StockPage() {
  const { slug = '' } = useParams()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  // The item whose "how long?" choice is open (one at a time).
  const [choosing, setChoosing] = useState<{ kind: Kind; id: number } | null>(null)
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
    mutationFn: async (change: { kind: Kind; id: number; available: boolean; until?: Until }) => {
      const { kind, id, available, until } = change
      const body = available ? { available } : { available, until }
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
  const closesAt = stock.data.closes_at ? formatTime(stock.data.closes_at, 'el') : null
  const markOut = (kind: Kind, id: number, until: Until) => {
    toggle.mutate({ kind, id, available: false, until })
    setChoosing(null)
  }

  const lists = [
    { kind: 'products' as Kind, title: T.products, sections: filter(stock.data.products, search) },
    { kind: 'modifiers' as Kind, title: T.options, sections: filter(stock.data.modifiers, search) },
  ].filter((list) => list.sections.length > 0)

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-4">
      <p className="text-stone-600">{T.stockHint}</p>
      <div className="relative">
        <span aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2">
          🔍
        </span>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => event.key === 'Escape' && setSearch('')}
          aria-label={T.searchStock}
          placeholder={T.searchStock}
          autoComplete="off"
          className="w-full rounded-full bg-white py-3 pr-12 pl-11 text-lg ring-1 ring-stone-300 outline-none focus:ring-2 focus:ring-brand-500 [&::-webkit-search-cancel-button]:hidden"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label={T.clearSearch}
            className="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-2xl text-stone-500 hover:bg-stone-100"
          >
            ×
          </button>
        )}
      </div>
      {lists.length === 0 && (
        <p className="py-10 text-center text-stone-600">{T.noResults(search.trim())}</p>
      )}
      {lists.map(({ kind, title, sections }) => (
        <section key={kind} aria-label={title}>
          <h2 className="mb-2 text-xl font-bold">{title}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {sections.map((section) => (
              <div key={section.name} className="rounded-2xl bg-white p-4 shadow-sm">
                <h3 className="mb-2 font-bold text-cocoa-600">{section.name}</h3>
                <ul className="divide-y divide-stone-100">
                  {section.items.map((item) => {
                    const available = !item.out_of_stock
                    const open = choosing?.kind === kind && choosing.id === item.id
                    return (
                      <li key={item.id} className="py-2">
                        <div className="flex items-center justify-between gap-3">
                          <span className={available ? '' : 'text-stone-400 line-through'}>
                            {item.name}
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={available}
                            aria-expanded={available ? open : undefined}
                            aria-label={item.name}
                            disabled={toggle.isPending}
                            onClick={() =>
                              available
                                ? setChoosing(open ? null : { kind, id: item.id })
                                : toggle.mutate({ kind, id: item.id, available: true })
                            }
                            className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${switchColour(item)}`}
                          >
                            {switchLabel(item)}
                          </button>
                        </div>
                        {open && (
                          <div
                            role="group"
                            aria-label={T.howLongOut(item.name)}
                            className="mt-2 flex flex-col items-end gap-2 text-sm"
                          >
                            <button
                              type="button"
                              onClick={() => markOut(kind, item.id, 'closing')}
                              className="rounded-full bg-red-100 px-3 py-2 font-semibold text-red-800"
                            >
                              {T.untilClosing(closesAt)}
                            </button>
                            <button
                              type="button"
                              onClick={() => markOut(kind, item.id, 'reactivated')}
                              className="rounded-full bg-red-200 px-3 py-2 font-semibold text-red-900"
                            >
                              {T.untilReactivated}
                            </button>
                            <button
                              type="button"
                              onClick={() => setChoosing(null)}
                              className="px-3 py-1 text-stone-600 underline"
                            >
                              {T.cancel}
                            </button>
                          </div>
                        )}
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

function switchLabel(item: StockItem): string {
  if (!item.out_of_stock) return T.available
  if (item.unavailable_until === null) return T.outOfStockUntilReactivated
  return T.outOfStockUntil(formatTime(item.unavailable_until, 'el'))
}

/** Green when available; red until closing; a stronger red until reactivated. */
function switchColour(item: StockItem): string {
  if (!item.out_of_stock) return 'bg-brand-100 text-brand-800'
  return item.unavailable_until === null ? 'bg-red-200 text-red-900' : 'bg-red-100 text-red-800'
}

/**
 * Items matching the search by their name or their section's name ("γάλα"
 * shows every milk option). Sections left empty are dropped.
 */
function filter(sections: StockSection[], search: string): StockSection[] {
  if (!search.trim()) return sections
  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => matchesSearch(search, item.name, section.name)),
    }))
    .filter((section) => section.items.length > 0)
}
