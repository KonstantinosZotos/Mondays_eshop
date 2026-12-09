/**
 * Delivery or pickup, and from which store (as on the website):
 * - Delivery: a saved address or a new one; the app finds the store that
 *   delivers there. Needs an account (the app keeps addresses in it).
 * - Pickup: the stores, closest first if the customer shares their location.
 */
import type { Store, StoreWithDistance } from '@mondays/api'
import { formatPrice, toCents } from '@mondays/web'
import type { TFunction } from 'i18next'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'

import { Button, Loading, Text } from '../../components/ui'
import { currentPosition, type Coordinates } from '../../lib/location'
import type { PickedAddress } from '../../lib/places'
import { colors, radius, space } from '../../theme'
import { formatAddress, toPickedAddress, useAddresses } from '../account/addresses'
import { LoginPrompt } from '../account/LoginPrompt'
import { useSession } from '../account/session'
import { useCart } from '../cart/CartProvider'
import { AddressSearch } from './AddressSearch'
import { type Fulfilment, type Setup, useOrderSetup } from './OrderSetup'
import { useDeliveryCheck, useNearbyStores, useStores } from './queries'
import { StoreStatusBadge } from './StoreStatusBadge'

export function SetupPanel({ onChosen }: { onChosen?: () => void }) {
  const { t } = useTranslation()
  const { setup, choose } = useOrderSetup()
  const { dispatch } = useCart()
  const [tab, setTab] = useState<Fulfilment>(setup?.fulfilment ?? 'delivery')

  function chosen(next: Setup) {
    choose(next)
    dispatch({ type: 'moveToStore', storeSlug: next.storeSlug }) // the cart follows
    onChosen?.()
  }

  return (
    <View style={{ gap: space.lg }}>
      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: 'row',
          backgroundColor: colors.stone100,
          borderRadius: radius.full,
          padding: 4,
        }}
      >
        {(['delivery', 'pickup'] as const).map((option) => {
          const selected = tab === option
          return (
            <Pressable
              key={option}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setTab(option)}
              style={{
                flex: 1,
                alignItems: 'center',
                paddingVertical: space.sm,
                borderRadius: radius.full,
                backgroundColor: selected ? colors.white : 'transparent',
              }}
            >
              <Text
                weight="semibold"
                style={{ color: selected ? colors.stone900 : colors.stone600 }}
              >
                {t(`setup.${option}`)}
              </Text>
            </Pressable>
          )
        })}
      </View>
      {tab === 'delivery' ? (
        <DeliveryPanel onChoose={chosen} onSwitchToPickup={() => setTab('pickup')} />
      ) : (
        <PickupPanel onChoose={chosen} />
      )}
    </View>
  )
}

// --- Delivery ---------------------------------------------------------------------------

function DeliveryPanel({
  onChoose,
  onSwitchToPickup,
}: {
  onChoose: (setup: Setup) => void
  onSwitchToPickup: () => void
}) {
  const { t, i18n } = useTranslation()
  const { session } = useSession()
  const { setup } = useOrderSetup()
  const [address, setAddress] = useState<PickedAddress | null>(setup?.address ?? null)
  const hasNumber = Boolean(address?.streetNumber)
  const check = useDeliveryCheck(address && hasNumber ? address : null)
  const saved = useAddresses()

  if (session.status === 'loading') return <Loading />
  if (session.status === 'anonymous') {
    return (
      <View style={{ gap: space.md }}>
        <Text>{t('mobile.loginForDelivery')}</Text>
        <LoginPrompt />
      </View>
    )
  }

  return (
    <View>
      {saved.data && saved.data.length > 0 && (
        <View style={{ marginBottom: space.lg }}>
          <Text weight="semibold" size={14} style={{ marginBottom: space.sm }}>
            {t('setup.myAddresses')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {saved.data.map((one) => {
              const picked = toPickedAddress(one)
              if (!picked) return null
              const selected = address?.savedAddressId === one.id
              return (
                <Pressable
                  key={one.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setAddress(picked)}
                  style={{
                    paddingHorizontal: space.lg,
                    paddingVertical: space.sm,
                    borderRadius: radius.full,
                    borderWidth: 1,
                    borderColor: selected ? colors.brand700 : colors.stone300,
                    backgroundColor: selected ? colors.brand700 : colors.white,
                  }}
                >
                  <Text
                    weight="semibold"
                    size={14}
                    style={{ color: selected ? colors.white : colors.stone900 }}
                  >
                    {one.label || formatAddress(one)}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>
      )}

      <AddressSearch
        label={t('setup.deliveryAddress')}
        onPick={setAddress}
        // Hide the previous address's result while a new one is typed, so its
        // "See the menu" button can't confirm the old address by mistake.
        onEdit={() => setAddress(null)}
      />

      {address && !hasNumber && (
        <Text size={14} accessibilityRole="alert" style={{ color: colors.amber800 }}>
          {t('setup.needsNumber')}
        </Text>
      )}
      {check.isFetching && !check.data && <Loading />}
      {check.isError && <Text style={{ color: colors.red700 }}>{t('app.error')}</Text>}

      {check.data &&
        address &&
        hasNumber &&
        (check.data.delivers && check.data.store ? (
          <View
            style={{
              backgroundColor: colors.brand50,
              borderRadius: radius.lg,
              padding: space.lg,
              gap: space.xs,
            }}
          >
            <Text size={14} muted>
              {t('setup.deliveredBy')}
            </Text>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.sm,
                flexWrap: 'wrap',
              }}
            >
              <Text weight="bold" size={18}>
                {check.data.store.name}
              </Text>
              <StoreStatusBadge status={check.data.store.status} />
            </View>
            <Text size={14}>{deliveryTerms(check.data.store, t, i18n.language)}</Text>
            <Button
              title={t('setup.seeMenu')}
              style={{ marginTop: space.md }}
              onPress={() =>
                onChoose({ fulfilment: 'delivery', storeSlug: check.data.store!.slug, address })
              }
            />
          </View>
        ) : (
          <View
            accessibilityRole="alert"
            style={{ backgroundColor: colors.amber50, borderRadius: radius.lg, padding: space.lg }}
          >
            <Text weight="semibold" style={{ color: colors.amber800 }}>
              {check.data.store
                ? // The area's store has switched delivery off for now.
                  t('setup.deliveryClosedHere', { store: check.data.store.name })
                : t('setup.noDelivery')}
            </Text>
            {check.data.store?.offers_pickup ? (
              <Button
                variant="link"
                title={t('setup.pickupFromStore', { store: check.data.store.name })}
                onPress={() =>
                  onChoose({
                    fulfilment: 'pickup',
                    storeSlug: check.data.store!.slug,
                    address: null,
                  })
                }
              />
            ) : (
              <Button variant="link" title={t('setup.pickupInstead')} onPress={onSwitchToPickup} />
            )}
          </View>
        ))}
    </View>
  )
}

// --- Pickup -----------------------------------------------------------------------------

function PickupPanel({ onChoose }: { onChoose: (setup: Setup) => void }) {
  const { t, i18n } = useTranslation()
  const [location, setLocation] = useState<Coordinates | null>(null)
  const [locating, setLocating] = useState(false)
  const [denied, setDenied] = useState(false)
  const nearby = useNearbyStores(location)
  const all = useStores()

  function locateMe() {
    setLocating(true)
    setDenied(false)
    currentPosition()
      .then(setLocation)
      .catch(() => setDenied(true))
      .finally(() => setLocating(false))
  }

  // Stores with pickup switched off stay in the list, greyed out, so nobody
  // wonders where their usual store went.
  const stores: (Store | StoreWithDistance)[] | undefined = location ? nearby.data : all.data

  return (
    <View style={{ gap: space.md }}>
      <Button
        variant="secondary"
        title={locating ? t('setup.locating') : t('setup.useMyLocation')}
        pending={locating}
        onPress={locateMe}
      />
      {denied && (
        <Text size={14} accessibilityRole="alert" style={{ color: colors.amber800 }}>
          {t('setup.locationDenied')}
        </Text>
      )}
      {!stores ? (
        <Loading />
      ) : (
        stores.map((store) => (
          <Pressable
            key={store.slug}
            accessibilityRole="button"
            accessibilityState={{ disabled: !store.offers_pickup }}
            disabled={!store.offers_pickup}
            onPress={() => onChoose({ fulfilment: 'pickup', storeSlug: store.slug, address: null })}
            style={({ pressed }) => ({
              backgroundColor: colors.white,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.stone200,
              padding: space.lg,
              opacity: !store.offers_pickup ? 0.55 : pressed ? 0.85 : 1,
            })}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: space.sm,
              }}
            >
              <Text weight="bold" size={17} style={{ flexShrink: 1 }}>
                {store.name}
              </Text>
              {store.offers_pickup ? (
                <StoreStatusBadge status={store.status} />
              ) : (
                <Text size={12} weight="semibold" muted>
                  {t('stores.pickupClosedBadge')}
                </Text>
              )}
            </View>
            <Text muted size={14} style={{ marginTop: space.xs }}>
              {store.address}
              {'distance_m' in store && ` · ${formatDistance(store.distance_m, i18n.language)}`}
            </Text>
          </Pressable>
        ))
      )}
    </View>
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
