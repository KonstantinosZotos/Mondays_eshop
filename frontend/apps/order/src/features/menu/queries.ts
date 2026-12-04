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
    // Pick up items the store marks out of stock (or back) while the page is open.
    refetchInterval: 20_000,
  })
}
