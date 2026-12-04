/**
 * Loading stores with TanStack Query: it caches the answers, shows loading and
 * error states, and refetches when the language (part of the key) changes.
 */
import { unwrap } from '@mondays/api'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { api } from '../../lib/api'

export function useStores() {
  const { i18n } = useTranslation()
  return useQuery({
    queryKey: ['stores', i18n.language],
    queryFn: async ({ signal }) => unwrap(await api.GET('/api/v1/stores/', { signal })),
  })
}

export function useStore(slug: string) {
  const { i18n } = useTranslation()
  return useQuery({
    queryKey: ['store', slug, i18n.language],
    queryFn: async ({ signal }) =>
      unwrap(await api.GET('/api/v1/stores/{slug}/', { params: { path: { slug } }, signal })),
    refetchInterval: 60_000, // keep "open/closed" current while the page is open
  })
}

interface Location {
  latitude: number
  longitude: number
}

/** Which store delivers to this location, if any. */
export function useDeliveryCheck(location: Location | null) {
  const { i18n } = useTranslation()
  return useQuery({
    queryKey: ['delivery-check', location, i18n.language],
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET('/api/v1/stores/delivery-check/', {
          params: { query: { lat: location!.latitude, lng: location!.longitude } },
          signal,
        }),
      ),
    enabled: location !== null,
  })
}

/** Pickup stores, closest to the location first. */
export function useNearbyStores(location: Location | null) {
  const { i18n } = useTranslation()
  return useQuery({
    queryKey: ['stores-nearby', location, i18n.language],
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET('/api/v1/stores/nearby/', {
          params: { query: { lat: location!.latitude, lng: location!.longitude } },
          signal,
        }),
      ),
    enabled: location !== null,
  })
}
