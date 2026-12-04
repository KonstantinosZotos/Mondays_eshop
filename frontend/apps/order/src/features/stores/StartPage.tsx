import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router'

import { useOrderSetup } from './orderSetup'
import { StoreSelector } from './StoreSelector'

/**
 * The first page: delivery or pickup, and from which store. Returning
 * customers who already chose go straight to their store's menu.
 */
export function StartPage() {
  const { t } = useTranslation()
  const storeSlug = useOrderSetup((state) => state.storeSlug)
  if (storeSlug) return <Navigate to={`/${storeSlug}`} replace />

  return (
    <main className="mx-auto max-w-lg px-4 py-8">
      <h1 className="text-2xl font-bold">{t('setup.title')}</h1>
      <p className="mt-1 mb-6 text-stone-600">{t('setup.hint')}</p>
      <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <StoreSelector />
      </div>
    </main>
  )
}
