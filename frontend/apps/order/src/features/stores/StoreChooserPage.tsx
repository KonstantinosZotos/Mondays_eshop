import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ErrorState, LoadingState } from '../../components/states'
import { useStores } from './queries'
import { StatusBadge } from './StoreBanner'

/**
 * A simple list of stores. Step 6b replaces this with the popup that finds
 * the store by the customer's address or location.
 */
export function StoreChooserPage() {
  const { t } = useTranslation()
  const stores = useStores()

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold">{t('stores.choose')}</h1>
      <p className="mt-1 text-stone-600">{t('stores.chooseHint')}</p>

      {stores.isPending && <LoadingState />}
      {stores.isError && <ErrorState onRetry={() => void stores.refetch()} />}
      {stores.data && (
        <ul className="mt-6 space-y-3">
          {stores.data.map((store) => (
            <li key={store.slug}>
              <Link
                to={`/${store.slug}`}
                className="flex items-center justify-between gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200 transition hover:ring-brand-500"
              >
                <div>
                  <p className="font-semibold">{store.name}</p>
                  <p className="text-sm text-stone-600">{store.address}</p>
                </div>
                <StatusBadge status={store.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
