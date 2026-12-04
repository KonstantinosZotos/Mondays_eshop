import type { Address } from '@mondays/api'
import { describe, expect, it } from 'vitest'

import { matchSavedAddress } from './session'

const home: Address = {
  id: 7,
  label: 'Σπίτι',
  street: 'Κρέμου',
  street_number: '112',
  floor: '3',
  doorbell_name: 'Ζώτος',
  city: 'Καλλιθέα',
  postal_code: '176 76',
  notes: '',
  latitude: 37.955,
  longitude: 23.701,
  is_default: true,
}
const typed = {
  label: 'Κρέμου 112, Καλλιθέα 176 76',
  latitude: 37.9551,
  longitude: 23.7011,
  street: 'Κρεμου', // no accent
  streetNumber: '112',
  city: 'Καλλιθέα',
  postalCode: '17676', // no space
}

describe('matchSavedAddress', () => {
  it('recognises a saved address typed again, ignoring accents and spaces', () => {
    expect(matchSavedAddress([home], typed)?.id).toBe(7)
  })

  it('recognises it by location when the street is written differently', () => {
    expect(matchSavedAddress([home], { ...typed, street: 'Kremou' })?.id).toBe(7)
  })

  it('does not match a different address', () => {
    const elsewhere = {
      ...typed,
      street: 'Ερμού',
      streetNumber: '10',
      latitude: 37.9757,
      longitude: 23.7339,
    }
    expect(matchSavedAddress([home], elsewhere)).toBeUndefined()
  })
})
