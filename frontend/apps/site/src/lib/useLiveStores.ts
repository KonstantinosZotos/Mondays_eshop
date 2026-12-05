import type { Store } from '@mondays/api'
import { useEffect, useState } from 'react'

import type { Lang } from './paths'

/**
 * The stores as built, then refreshed in the browser: open/closed changes
 * through the day, while the page was built once.
 */
export function useLiveStores(built: Store[], lang: Lang): Store[] {
  const [stores, setStores] = useState(built)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/v1/stores/', { headers: { 'Accept-Language': lang }, signal: controller.signal })
      .then((response) => (response.ok ? (response.json() as Promise<Store[]>) : null))
      .then((fresh) => fresh && setStores(fresh))
      .catch(() => {}) // keep the built data
    return () => controller.abort()
  }, [lang])
  return stores
}
