import { unwrap } from '@mondays/api'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { api } from '../../lib/api'

export function useMenu(storeSlug: string) {
  const { i18n } = useTranslation()
  return useQuery({
    queryKey: ['menu', storeSlug, i18n.language],
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET('/api/v1/stores/{slug}/menu/', {
          params: { path: { slug: storeSlug } },
          signal,
        }),
      ),
    refetchInterval: 120_000, // pick up items going out of stock
  })
}
