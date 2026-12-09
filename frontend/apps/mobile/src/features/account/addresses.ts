import { type Address, unwrap } from '@mondays/api'
import { useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import type { PickedAddress } from '../../lib/places'
import { useSession } from './session'

/** The customer's saved addresses (only when logged in). */
export function useAddresses() {
  const { session } = useSession()
  return useQuery({
    queryKey: ['addresses'],
    queryFn: async () => unwrap(await api.GET('/api/v1/accounts/addresses/')),
    enabled: session.status === 'authenticated',
  })
}

/** "Ermou 10, Athina" */
export function formatAddress(address: Pick<Address, 'street' | 'street_number' | 'city'>): string {
  return `${address.street} ${address.street_number}, ${address.city}`
}

/** A saved address in the shape the store choice uses (null without a location). */
export function toPickedAddress(address: Address): PickedAddress | null {
  if (address.latitude === null || address.longitude === null) return null
  return {
    label: `${formatAddress(address)} ${address.postal_code}`.trim(),
    latitude: address.latitude,
    longitude: address.longitude,
    street: address.street,
    streetNumber: address.street_number,
    city: address.city,
    postalCode: address.postal_code,
    savedAddressId: address.id,
  }
}

/**
 * The saved address that matches the address chosen for delivery, if any:
 * picked from the saved addresses, or typed again in the search (same street,
 * number and postcode, or within a few metres). Its floor and doorbell then
 * fill in at checkout.
 */
export function matchSavedAddress(
  addresses: Address[] | undefined,
  picked: PickedAddress | null,
): Address | undefined {
  if (!addresses || !picked) return undefined
  return (
    addresses.find((a) => a.id === picked.savedAddressId) ??
    addresses.find(
      (a) =>
        normalize(a.street) === normalize(picked.street) &&
        normalize(a.street_number) === normalize(picked.streetNumber) &&
        a.postal_code.replace(/\s/g, '') === picked.postalCode.replace(/\s/g, ''),
    ) ??
    addresses.find(
      (a) =>
        a.latitude !== null &&
        a.longitude !== null &&
        metresBetween(a.latitude, a.longitude, picked.latitude, picked.longitude) < 25,
    )
  )
}

/** "Κρέμου " and "κρεμου" are the same street: lower case, no accents, no spaces around. */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // accents (written as a range: phones' JS lacks \p{...})
    .toLowerCase()
    .trim()
}

/** Distance on the Earth's surface (haversine formula), in metres. */
function metresBetween(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.sqrt(a))
}
