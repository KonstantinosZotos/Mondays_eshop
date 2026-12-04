import { Link, Navigate } from 'react-router'

import { T } from '../../texts'
import { useMyStores } from './queries'

/** Staff of one store go straight to it; HQ chooses. */
export function StorePicker() {
  const stores = useMyStores().data ?? []
  if (stores.length === 1) return <Navigate to={`/stores/${stores[0].slug}`} replace />
  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <h1 className="mb-4 text-2xl font-bold">{T.chooseStore}</h1>
      <ul className="space-y-3">
        {stores.map((store) => (
          <li key={store.slug}>
            <Link
              to={`/stores/${store.slug}`}
              className="block rounded-2xl bg-white p-5 text-lg font-semibold shadow-sm hover:ring-2 hover:ring-brand-500"
            >
              {store.name}
              <span className="block text-sm font-normal text-stone-600">{store.address}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
