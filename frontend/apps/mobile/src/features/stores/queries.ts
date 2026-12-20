import { unwrap } from '@mondays/api'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { api } from '../../lib/api'
import type { Coordinates } from '../../lib/location'

// The language is part of each key: switching language loads the texts again.

export function useStores() {
  const { i18n } = useTranslation()
  return useQuery({
    queryKey: ['stores', i18n.language],
    queryFn: async () => unwrap(await api.GET('/api/v1/stores/')),
    refetchInterval: 60_000, // keep "open/closed" current while the app is open
  })
}

/** A store's menu (shared by the menu screen and "order again"). */
export function menuQuery(slug: string, language: string) {
  return queryOptions({
    queryKey: ['menu', slug, language],
    queryFn: async () =>
      unwrap(await api.GET('/api/v1/stores/{slug}/menu/', { params: { path: { slug } } })),
  })
}

export function useMenu(slug: string) {
  const { i18n } = useTranslation()
  // Every minute while the app is open, like the website: products go out of stock.
  return useQuery({ ...menuQuery(slug, i18n.language), refetchInterval: 60_000 })
}

/** Which store delivers to this location, if any. */
export function useDeliveryCheck(location: Coordinates | null) {
  const { i18n } = useTranslation()
  return useQuery({
    queryKey: ['delivery-check', location?.latitude, location?.longitude, i18n.language],
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/stores/delivery-check/', {
          params: { query: { lat: location!.latitude, lng: location!.longitude } },
        }),
      ),
    enabled: location !== null,
  })
}

/** The stores, closest to the location first. */
export function useNearbyStores(location: Coordinates | null) {
  const { i18n } = useTranslation()
  return useQuery({
    queryKey: ['stores-nearby', location?.latitude, location?.longitude, i18n.language],
    refetchInterval: 60_000, // open/closed
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/stores/nearby/', {
          params: { query: { lat: location!.latitude, lng: location!.longitude } },
        }),
      ),
    enabled: location !== null,
  })
}
