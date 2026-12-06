import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate, useSearchParams } from 'react-router'

import { LoadingState } from '../../components/states'
import { GuestStampCards } from '../loyalty/GuestStampCards'
import { toPickedAddress, useAddresses, useSession } from '../account/session'
import { useOrderSetup } from './orderSetup'
import { useDeliveryCheck } from './queries'
import { StoreSelector } from './StoreSelector'

/**
 * The first page: delivery or pickup, and from which store.
 * - Returning customers who already chose go straight to their store's menu.
 * - Logged-in customers with a default address that a store delivers to skip
 *   the question: that store's menu opens with delivery to that address.
 * - ?tab=pickup or ?tab=delivery opens that tab (the marketing site's buttons).
 * - Guests see the stamp cards under it, with an invitation to sign up.
 */
export function StartPage() {
  const storeSlug = useOrderSetup((state) => state.storeSlug)
  if (storeSlug) return <Navigate to={`/${storeSlug}`} replace />
  return <FirstVisit />
}

function FirstVisit() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const tab = params.get('tab')
  const initialTab = tab === 'pickup' || tab === 'delivery' ? tab : undefined
  const choose = useOrderSetup((state) => state.choose)
  const session = useSession()
  const addresses = useAddresses()
  const defaultAddress = useMemo(() => {
    const saved = addresses.data?.find((address) => address.is_default)
    return saved ? toPickedAddress(saved) : null
  }, [addresses.data])
  const check = useDeliveryCheck(defaultAddress)

  const deliveringStore = check.data?.store
  useEffect(() => {
    if (deliveringStore && defaultAddress) {
      choose({ fulfilment: 'delivery', storeSlug: deliveringStore.slug, address: defaultAddress })
      void navigate(`/${deliveringStore.slug}`, { replace: true })
    }
  }, [deliveringStore, defaultAddress, choose, navigate])

  const loggedIn = session.data?.type === 'authenticated'
  const stillChecking =
    session.isPending ||
    (loggedIn && addresses.isPending) ||
    (defaultAddress !== null && (check.isPending || Boolean(deliveringStore)))
  if (stillChecking) return <LoadingState />

  return (
    <main className="mx-auto max-w-lg px-4 py-8">
      <h1 className="text-2xl font-bold">{t('setup.title')}</h1>
      <p className="mt-1 mb-6 text-stone-600">{t('setup.hint')}</p>
      <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <StoreSelector initialTab={initialTab} />
      </div>
      <GuestStampCards />
    </main>
  )
}
