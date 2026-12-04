/**
 * Who is logged in, as TanStack Query data shared by every screen: the header,
 * the account pages and (in step 7b) checkout read the same cached answer.
 */
import { type Address, type AddressInput, type Profile, unwrap } from '@mondays/api'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { api } from '../../lib/api'
import { type AuthOutcome, getSession, logout } from '../../lib/auth'
import type { PickedAddress } from '../../lib/places'

export const SESSION_KEY = ['session']

export function useSession() {
  return useQuery({ queryKey: SESSION_KEY, queryFn: getSession, staleTime: 5 * 60_000 })
}

export function useIsLoggedIn(): boolean {
  return useSession().data?.type === 'authenticated'
}

/** Call after login, signup or verification, with allauth's answer. */
export function useSetSession() {
  const queryClient = useQueryClient()
  return (outcome: AuthOutcome) => {
    queryClient.setQueryData(SESSION_KEY, outcome)
    void queryClient.invalidateQueries({ queryKey: ['profile'] })
    void queryClient.invalidateQueries({ queryKey: ['addresses'] })
  }
}

/**
 * Logs out, then reloads the app at the start page. The full reload also
 * wipes everything personal held in memory (profile, addresses), which matters
 * on a shared computer. The cart is kept (it's saved in the browser).
 */
export async function logoutAndRestart(): Promise<void> {
  await logout()
  window.location.assign('/')
}

// --- Profile and addresses (our own API) -------------------------------------------------

export function useProfile() {
  const loggedIn = useIsLoggedIn()
  return useQuery({
    queryKey: ['profile'],
    queryFn: async ({ signal }) => unwrap(await api.GET('/api/v1/accounts/me/', { signal })),
    enabled: loggedIn,
  })
}

export function useUpdateProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (changes: Partial<Profile>) =>
      unwrap(await api.PATCH('/api/v1/accounts/me/', { body: changes })),
    onSuccess: (profile) => queryClient.setQueryData(['profile'], profile),
  })
}

export function useAddresses() {
  const loggedIn = useIsLoggedIn()
  const { i18n } = useTranslation()
  return useQuery({
    queryKey: ['addresses', i18n.language],
    queryFn: async ({ signal }) => unwrap(await api.GET('/api/v1/accounts/addresses/', { signal })),
    enabled: loggedIn,
  })
}

/** Add, change, delete or make default; the list reloads afterwards. */
export function useAddressActions() {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['addresses'] })
  const path = (id: number) => ({ params: { path: { address_id: id } } })

  return {
    create: useMutation({
      mutationFn: async (data: AddressInput) =>
        unwrap(await api.POST('/api/v1/accounts/addresses/', { body: data })),
      onSuccess: refresh,
    }),
    update: useMutation({
      mutationFn: async ({ id, data }: { id: number; data: Partial<AddressInput> }) =>
        unwrap(
          await api.PATCH('/api/v1/accounts/addresses/{address_id}/', { ...path(id), body: data }),
        ),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: async (id: number) => {
        await api.DELETE('/api/v1/accounts/addresses/{address_id}/', path(id))
      },
      onSuccess: refresh,
    }),
    makeDefault: useMutation({
      mutationFn: async (id: number) =>
        unwrap(await api.POST('/api/v1/accounts/addresses/{address_id}/set-default/', path(id))),
      onSuccess: refresh,
    }),
  }
}

/** "Ermou 10, Athina" */
export function formatAddress(address: Pick<Address, 'street' | 'street_number' | 'city'>): string {
  return `${address.street} ${address.street_number}, ${address.city}`
}

/** A saved address in the shape the store selector uses (null without a location). */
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
 * number and postcode, or within a few metres).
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
    .replace(/\p{Diacritic}/gu, '')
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
