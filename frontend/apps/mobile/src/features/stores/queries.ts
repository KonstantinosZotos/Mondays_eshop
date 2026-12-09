import { unwrap } from '@mondays/api'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { api } from '../../lib/api'
import { persisted } from '../../lib/persisted'

/** The chosen store as saved on the phone (screens use useStoreChoice in StoreChoice.tsx). */
export const savedStore = persisted('mondays.store')

// The language is part of the key: switching language loads the texts again.
export function useStores() {
  const { i18n } = useTranslation()
  return useQuery({
    queryKey: ['stores', i18n.language],
    queryFn: async () => unwrap(await api.GET('/api/v1/stores/')),
  })
}

export function useMenu(slug: string) {
  const { i18n } = useTranslation()
  return useQuery({
    queryKey: ['menu', slug, i18n.language],
    queryFn: async () =>
      unwrap(await api.GET('/api/v1/stores/{slug}/menu/', { params: { path: { slug } } })),
  })
}
