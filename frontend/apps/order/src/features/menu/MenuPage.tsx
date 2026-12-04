import { ApiError, type MenuProduct } from '@mondays/api'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { ErrorState, LoadingState, NotFoundState } from '../../components/states'
import { CartBar } from '../cart/CartBar'
import { useStore } from '../stores/queries'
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
  const [openProduct, setOpenProduct] = useState<MenuProduct | null>(null)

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
      <main className="mx-auto max-w-5xl px-4 pb-28">
        <section className="py-5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold">{store.data.name}</h1>
            <StatusBadge status={store.data.status} />
          </div>
          <p className="mt-1 text-sm text-stone-600">
            {store.data.address} ·{' '}
            <Link to="/" className="font-semibold text-brand-700 underline">
              {t('stores.change')}
            </Link>
          </p>
          <div className="mt-4 empty:hidden">
            <StoreBanner store={store.data} />
          </div>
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
                        onOpen={() => setOpenProduct(product)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </main>

      <ProductDialog
        product={openProduct}
        storeSlug={storeSlug}
        currency={menu.data.currency}
        canOrder={store.data.status === 'open'}
        onClose={() => setOpenProduct(null)}
      />
      <CartBar storeSlug={storeSlug} />
    </>
  )
}
