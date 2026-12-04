/**
 * Address search with Google Places (Places API (New) through the Maps
 * JavaScript API), wrapped in a small interface of our own so that:
 * - the rest of the app doesn't depend on Google's types,
 * - tests can replace this module with a fake,
 * - the app still works (pickup only) when no key is configured.
 *
 * Billing: suggestions typed in one search share a "session token", so Google
 * charges the session once when an address is picked instead of per keystroke.
 */
import { importLibrary, setOptions } from '@googlemaps/js-api-loader'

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
  pick: () => Promise<PickedAddress>
}

const API_KEY: string | undefined = import.meta.env.VITE_GOOGLE_MAPS_API_KEY
// Prefer results around Athens, where the stores are.
const ATHENS_BIAS = { center: { lat: 37.98, lng: 23.73 }, radius: 30_000 }

let configured = false
let sessionToken: google.maps.places.AutocompleteSessionToken | null = null

export function isAddressSearchAvailable(): boolean {
  return Boolean(API_KEY)
}

async function placesLibrary(language: string) {
  if (!configured) {
    setOptions({ key: API_KEY, v: 'weekly', language, region: 'GR' })
    configured = true
  }
  return importLibrary('places')
}

export async function searchAddresses(
  input: string,
  language: string,
): Promise<AddressSuggestion[]> {
  if (!API_KEY || input.trim().length < 3) return []
  const places = await placesLibrary(language)
  sessionToken ??= new places.AutocompleteSessionToken()

  const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
    input,
    sessionToken,
    language,
    includedRegionCodes: ['gr'],
    locationBias: ATHENS_BIAS,
  })

  return suggestions.flatMap(({ placePrediction: prediction }) =>
    prediction
      ? [
          {
            id: prediction.placeId,
            mainText: prediction.mainText?.text ?? prediction.text.text,
            secondaryText: prediction.secondaryText?.text ?? '',
            pick: () => pickPlace(prediction),
          },
        ]
      : [],
  )
}

async function pickPlace(prediction: google.maps.places.PlacePrediction): Promise<PickedAddress> {
  const { place } = await prediction
    .toPlace()
    .fetchFields({ fields: ['formattedAddress', 'location', 'addressComponents'] })
  sessionToken = null // the session ends when an address is picked
  if (!place.location) throw new Error('The chosen place has no location.')

  const component = (type: string) =>
    place.addressComponents?.find((c) => c.types.includes(type))?.longText ?? ''
  return {
    label: place.formattedAddress ?? prediction.text.text,
    latitude: place.location.lat(),
    longitude: place.location.lng(),
    street: component('route'),
    streetNumber: component('street_number'),
    city: component('locality') || component('administrative_area_level_3'),
    postalCode: component('postal_code'),
  }
}
