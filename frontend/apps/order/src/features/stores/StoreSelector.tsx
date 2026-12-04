/**
 * "How would you like to order?" Delivery (type an address: which store
 * delivers there?) or pickup (stores closest to you).
 */
import type { Store, StoreWithDistance } from '@mondays/api'
import type { TFunction } from 'i18next'
import { Tabs } from 'radix-ui'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { LoadingState } from '../../components/states'
import { type Coordinates, currentPosition, isGeolocationAvailable } from '../../lib/geolocation'
import { formatPrice, toCents } from '@mondays/web'
import type { PickedAddress } from '../../lib/places'
import { formatAddress, toPickedAddress, useAddresses } from '../account/session'
import { AddressSearch } from './AddressSearch'
import { type Fulfilment, useOrderSetup } from './orderSetup'
import { useDeliveryCheck, useNearbyStores, useStores } from './queries'
import { StatusBadge } from './StoreBanner'

type Choice = { fulfilment: Fulfilment; storeSlug: string; address?: PickedAddress }

interface Props {
  initialTab?: Fulfilment
  onChosen?: () => void
}

export function StoreSelector({ initialTab, onChosen }: Props) {
  const { t } = useTranslation()
  const savedFulfilment = useOrderSetup((state) => state.fulfilment)
  const choose = useOrderSetup((state) => state.choose)
  const navigate = useNavigate()
  const [tab, setTab] = useState<Fulfilment>(initialTab ?? savedFulfilment ?? 'delivery')

  function onChoose(choice: Choice) {
    choose(choice)
    onChosen?.()
    void navigate(`/${choice.storeSlug}`)
  }

  const tabClass =
    'flex-1 rounded-full py-2 font-semibold text-stone-600 data-[state=active]:bg-white data-[state=active]:text-stone-900 data-[state=active]:shadow-sm'

  return (
    <Tabs.Root value={tab} onValueChange={(value) => setTab(value as Fulfilment)}>
      <Tabs.List aria-label={t('setup.title')} className="flex rounded-full bg-stone-100 p-1">
        <Tabs.Trigger value="delivery" className={tabClass}>
          {t('setup.delivery')}
        </Tabs.Trigger>
        <Tabs.Trigger value="pickup" className={tabClass}>
          {t('setup.pickup')}
        </Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="delivery" className="pt-5">
        <DeliveryPanel onChoose={onChoose} onSwitchToPickup={() => setTab('pickup')} />
      </Tabs.Content>
      <Tabs.Content value="pickup" className="pt-5">
        <PickupPanel onChoose={onChoose} />
      </Tabs.Content>
    </Tabs.Root>
  )
}

// --- Delivery ---------------------------------------------------------------------------

function DeliveryPanel({
  onChoose,
  onSwitchToPickup,
}: {
  onChoose: (choice: Choice) => void
  onSwitchToPickup: () => void
}) {
  const { t, i18n } = useTranslation()
  const savedAddress = useOrderSetup((state) => state.address)
  const [address, setAddress] = useState<PickedAddress | null>(savedAddress)
  const hasNumber = Boolean(address?.streetNumber)
  const check = useDeliveryCheck(address && hasNumber ? address : null)
  const myAddresses = useAddresses() // only loads when logged in

  return (
    <div className="space-y-4">
      {myAddresses.data && myAddresses.data.length > 0 && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{t('setup.myAddresses')}</legend>
          <div className="flex flex-wrap gap-2">
            {myAddresses.data.map((saved) => {
              const picked = toPickedAddress(saved)
              if (!picked) return null
              const chosen = address?.savedAddressId === saved.id
              return (
                <button
                  key={saved.id}
                  type="button"
                  aria-pressed={chosen}
                  onClick={() => setAddress(picked)}
                  className="rounded-full bg-white px-4 py-2 text-sm font-semibold ring-1 ring-stone-300 hover:ring-brand-500 aria-pressed:bg-brand-700 aria-pressed:text-white aria-pressed:ring-brand-700"
                >
                  {saved.label || formatAddress(saved)}
                </button>
              )
            })}
          </div>
        </fieldset>
      )}
      <AddressSearch
        label={t('setup.deliveryAddress')}
        initialValue={savedAddress?.label}
        onPick={setAddress}
        // Hide the previous address's result while a new one is typed, so its
        // "See the menu" button can't confirm the old address by mistake.
        onEdit={() => setAddress(null)}
      />

      {address && !hasNumber && (
        <p role="alert" className="text-sm text-amber-800">
          {t('setup.needsNumber')}
        </p>
      )}
      {check.isFetching && !check.data && <LoadingState />}
      {check.isError && <p className="text-sm text-red-700">{t('app.error')}</p>}

      {check.data && address && hasNumber && (
        <>
          {check.data.delivers && check.data.store ? (
            <div className="rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-200">
              <p className="text-sm text-stone-600">{t('setup.deliveredBy')}</p>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-lg font-bold">{check.data.store.name}</p>
                <StatusBadge status={check.data.store.status} />
              </div>
              <p className="mt-1 text-sm text-stone-700">
                {deliveryTerms(check.data.store, t, i18n.language)}
              </p>
              <button
                type="button"
                onClick={() =>
                  onChoose({ fulfilment: 'delivery', storeSlug: check.data.store!.slug, address })
                }
                className="mt-4 w-full rounded-full bg-brand-700 py-3 font-semibold text-white hover:bg-brand-800"
              >
                {t('setup.seeMenu')}
              </button>
            </div>
          ) : (
            <div role="alert" className="rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
              <p className="font-semibold text-amber-900">
                {check.data.store
                  ? // The area's store has switched delivery off for now.
                    t('setup.deliveryClosedHere', { store: check.data.store.name })
                  : t('setup.noDelivery')}
              </p>
              {check.data.store?.offers_pickup ? (
                <button
                  type="button"
                  onClick={() =>
                    onChoose({ fulfilment: 'pickup', storeSlug: check.data.store!.slug })
                  }
                  className="mt-3 font-semibold text-brand-700 underline"
                >
                  {t('setup.pickupFromStore', { store: check.data.store.name })}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSwitchToPickup}
                  className="mt-3 font-semibold text-brand-700 underline"
                >
                  {t('setup.pickupInstead')}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// --- Pickup -----------------------------------------------------------------------------

function PickupPanel({ onChoose }: { onChoose: (choice: Choice) => void }) {
  const { t, i18n } = useTranslation()
  const [location, setLocation] = useState<Coordinates | null>(null)
  const [locating, setLocating] = useState(false)
  const [locationDenied, setLocationDenied] = useState(false)
  const nearby = useNearbyStores(location)
  const all = useStores()

  function locateMe() {
    setLocating(true)
    setLocationDenied(false)
    currentPosition()
      .then(setLocation)
      .catch(() => setLocationDenied(true))
      .finally(() => setLocating(false))
  }

  // Stores with pickup switched off stay in the list, greyed out, so nobody
  // wonders where their usual store went.
  const stores: (Store | StoreWithDistance)[] | undefined = location ? nearby.data : all.data

  return (
    <div className="space-y-4">
      {isGeolocationAvailable() && (
        <button
          type="button"
          onClick={locateMe}
          disabled={locating}
          className="w-full rounded-full bg-white py-3 font-semibold text-brand-700 ring-1 ring-brand-500 hover:bg-brand-50 disabled:opacity-60"
        >
          {locating ? t('setup.locating') : t('setup.useMyLocation')}
        </button>
      )}
      {locationDenied && (
        <p role="alert" className="text-sm text-amber-800">
          {t('setup.locationDenied')}
        </p>
      )}
      <AddressSearch
        label={t('setup.searchNearAddress')}
        onPick={(address) => setLocation(address)}
      />

      {!stores ? (
        <LoadingState />
      ) : (
        <ul className="space-y-2">
          {stores.map((store) => (
            <li key={store.slug}>
              <button
                type="button"
                onClick={() => onChoose({ fulfilment: 'pickup', storeSlug: store.slug })}
                disabled={!store.offers_pickup}
                className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white p-4 text-left ring-1 ring-stone-200 hover:ring-brand-500 disabled:opacity-60 disabled:hover:ring-stone-200"
              >
                <span>
                  <span className="block font-semibold">{store.name}</span>
                  <span className="block text-sm text-stone-600">
                    {store.address}
                    {'distance_m' in store &&
                      ` · ${formatDistance(store.distance_m, i18n.language)}`}
                  </span>
                </span>
                {store.offers_pickup ? (
                  <StatusBadge status={store.status} />
                ) : (
                  <span className="rounded-full bg-stone-200 px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-stone-700">
                    {t('stores.pickupClosedBadge')}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** "Delivery fee €1.50 · minimum order €8.00", or "Free delivery" when there's no fee. */
function deliveryTerms(store: Store, t: TFunction, language: string): string {
  const money = (price: string) => formatPrice(toCents(price), 'EUR', language)
  const fee = toCents(store.delivery_fee)
  const minimum = toCents(store.min_order_for_delivery)
  return [
    fee > 0 ? t('setup.deliveryFee', { fee: money(store.delivery_fee) }) : t('setup.freeDelivery'),
    minimum > 0 && t('setup.minimumOrder', { minimum: money(store.min_order_for_delivery) }),
  ]
    .filter(Boolean)
    .join(' · ')
}

/** 850 -> "850 m", 1234 -> "1.2 km" (Greek: "1,2 km"). */
function formatDistance(metres: number, language: string): string {
  if (metres < 1000) return `${metres} m`
  const km = new Intl.NumberFormat(language === 'el' ? 'el-GR' : 'en-GB', {
    maximumFractionDigits: 1,
  }).format(metres / 1000)
  return `${km} km`
}
