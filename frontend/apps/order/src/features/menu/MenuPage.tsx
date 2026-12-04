import { ApiError, type MenuProduct } from '@mondays/api'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { ErrorState, LoadingState, NotFoundState } from '../../components/states'
import { CartBar } from '../cart/CartBar'
import { CartPanel } from '../cart/CartPanel'
import { ReorderNotice } from '../orders/ReorderNotice'
import { useApplyReorder } from '../orders/useReorder'
import { useStore } from '../stores/queries'
import { SetupBar } from '../stores/SetupBar'
import { StatusBadge, StoreBanner } from '../stores/StoreBanner'
import { categoryElementId } from './categoryElementId'
import { CategoryNav } from './CategoryNav'
import { ProductCard } from './ProductCard'
import { ProductDialog } from './ProductDialog'
import { useMenu } from './queries'

export function MenuPage() {
  const { t } = useTranslation()
  const { storeSlug = '' } = useParams()
  const store = useStore(storeSlug)
  const menu = useMenu(storeSlug)
  // The id, not the product: the popup then shows the latest menu data
  // (e.g. the item going out of stock while it is open).
  const [openProductId, setOpenProductId] = useState<number | null>(null)
  const queryClient = useQueryClient()
  // When the menu changes, the cart checks its items again.
  useEffect(() => {
    if (menu.dataUpdatedAt)
      void queryClient.invalidateQueries({ queryKey: ['cart-quote', storeSlug] })
  }, [menu.dataUpdatedAt, storeSlug, queryClient])
  const reorder = useApplyReorder(storeSlug, menu.data)

  if (store.error instanceof ApiError && store.error.status === 404) {
    return <NotFoundState message={t('stores.notFound')} />
  }
  if (store.isError || menu.isError) {
    return (
      <ErrorState
        onRetry={() => {
          void store.refetch()
          void menu.refetch()
        }}
      />
    )
  }
  if (store.isPending || menu.isPending) return <LoadingState />

  const categories = menu.data.categories

  return (
    <>
      <div className="mx-auto grid max-w-6xl gap-6 px-4 lg:grid-cols-[1fr_22rem]">
        <main className="min-w-0 pb-28">
          <section className="space-y-4 py-5">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold">{store.data.name}</h1>
              <StatusBadge status={store.data.status} />
            </div>
            <p className="-mt-3 text-sm text-stone-600">{store.data.address}</p>
            <SetupBar store={store.data} />
            <div className="empty:hidden">
              <StoreBanner store={store.data} />
            </div>
            {reorder.result && <ReorderNotice result={reorder.result} onClose={reorder.dismiss} />}
          </section>

          {categories.length === 0 ? (
            <p className="py-16 text-center text-stone-600">{t('menu.empty')}</p>
          ) : (
            <>
              <CategoryNav categories={categories} />
              {categories.map((category) => (
                <section
                  key={category.slug}
                  id={categoryElementId(category.slug)}
                  aria-labelledby={`${categoryElementId(category.slug)}-title`}
                  className="scroll-mt-20 pt-6"
                >
                  <h2
                    id={`${categoryElementId(category.slug)}-title`}
                    className="mb-3 text-xl font-bold text-cocoa-600"
                  >
                    {category.name}
                  </h2>
                  <ul className="grid gap-3 md:grid-cols-2">
                    {category.products.map((product) => (
                      <li key={product.id}>
                        <ProductCard
                          product={product}
                          currency={menu.data.currency}
                          onOpen={() => setOpenProductId(product.id)}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </>
          )}
        </main>

        {/* Large screens: the cart stays beside the menu while scrolling. */}
        <aside className="hidden lg:block">
          <div className="sticky top-4 mt-5 max-h-[calc(100dvh-2rem)] overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-stone-200">
            <CartPanel storeSlug={storeSlug} />
          </div>
        </aside>
      </div>

      <ProductDialog
        product={findProduct(categories, openProductId)}
        storeSlug={storeSlug}
        currency={menu.data.currency}
        canOrder={store.data.status === 'open'}
        onClose={() => setOpenProductId(null)}
      />
      <CartBar storeSlug={storeSlug} />
    </>
  )
}

function findProduct(
  categories: { products: MenuProduct[] }[],
  id: number | null,
): MenuProduct | null {
  if (id === null) return null
  return categories.flatMap((category) => category.products).find((p) => p.id === id) ?? null
}
