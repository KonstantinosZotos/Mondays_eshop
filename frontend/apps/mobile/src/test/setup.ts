/**
 * Runs before every test file. The phone's features don't exist in tests, so
 * they are replaced: the encrypted storage by a plain in-memory map, the
 * notch / safe areas by zeros, and the API by tests/fakeApi.ts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'

import { loadSavedCart } from '../features/cart/CartProvider'
import { savedSetup } from '../features/stores/OrderSetup'
import i18n from '../i18n'
import { sessionToken } from '../lib/session'

// Phones (Hermes) have no browser `crypto`; remove Node's, so code that needs
// it fails here too instead of only on the phone.
Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true })

const mockStorage = new Map<string, string>()

jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockStorage.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockStorage.set(key, value),
  deleteItemAsync: async (key: string) => void mockStorage.delete(key),
}))

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
)

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react')
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissAll: jest.fn() },
    // A screen in a test is "focused" once, when it appears.
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  }
})

beforeEach(async () => {
  // Every test starts as a fresh install: nothing saved, nobody logged in.
  sessionToken.set(null)
  savedSetup.set(null)
  mockStorage.clear()
  await AsyncStorage.clear()
  await loadSavedCart() // an empty cart
  jest.clearAllMocks()
  await i18n.changeLanguage('en')
})

export { mockStorage as stored }
