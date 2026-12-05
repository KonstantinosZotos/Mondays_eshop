import { useRef } from 'react'

import { PageHero } from '../components/PageHero'
import { StoreList } from '../components/StoreList'
import { storesText } from '../content/stores'
import { loadStores } from '../lib/data.server'
import { langOfRequest } from '../lib/paths'
import { pageMeta } from '../lib/seo'
import { useLiveStores } from '../lib/useLiveStores'
import { usePageMotion } from '../lib/usePageMotion'
import type { Route } from './+types/stores'

export async function loader({ request }: Route.LoaderArgs) {
  const lang = langOfRequest(request)
  return { lang, stores: await loadStores(lang) }
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const t = storesText[loaderData.lang].page
  return pageMeta({ title: t.title, description: t.description, pathname: location.pathname })
}

export default function StoresPage({ loaderData }: Route.ComponentProps) {
  const { lang } = loaderData
  const t = storesText[lang].page
  const stores = useLiveStores(loaderData.stores, lang)
  const root = useRef<HTMLElement>(null)
  usePageMotion(root)
  return (
    <main ref={root}>
      <PageHero label={t.label} title={[t.title1, t.title2]} intro={t.intro} />
      <StoreList stores={stores} lang={lang} />
    </main>
  )
}
