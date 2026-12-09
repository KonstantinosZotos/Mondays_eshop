/**
 * Address search, through our API (/api/v1/places/), which asks Google with a
 * key kept on the server. A "session" groups one search's suggestions with the
 * address finally picked, so Google bills the search once.
 */
import { unwrap } from '@mondays/api'
import { randomUUID } from 'expo-crypto'

import { api } from './api'

export interface PickedAddress {
  label: string // "Ermou 10, Athina 105 63, Greece"
  latitude: number
  longitude: number
  street: string
  streetNumber: string // empty if Google didn't return one
  city: string
  postalCode: string
  savedAddressId?: number // set when it comes from the customer's saved addresses
}

export interface AddressSuggestion {
  id: string
  mainText: string // "Ermou 10"
  secondaryText: string // "Athina, Greece"
}

// Phones have no browser `crypto` (the shared randomId uses it): Expo's own module.
export const newSearchSession = randomUUID

export async function suggestAddresses(
  text: string,
  session: string,
): Promise<AddressSuggestion[]> {
  const suggestions = unwrap(
    await api.GET('/api/v1/places/suggestions/', { params: { query: { q: text, session } } }),
  )
  return suggestions.map((s) => ({
    id: s.id,
    mainText: s.main_text,
    secondaryText: s.secondary_text,
  }))
}

export async function pickAddress(placeId: string, session: string): Promise<PickedAddress> {
  const place = unwrap(
    await api.GET('/api/v1/places/{place_id}/', {
      params: { path: { place_id: placeId }, query: { session } },
    }),
  )
  return {
    label: place.label,
    latitude: place.latitude,
    longitude: place.longitude,
    street: place.street,
    streetNumber: place.street_number,
    city: place.city,
    postalCode: place.postal_code,
  }
}
