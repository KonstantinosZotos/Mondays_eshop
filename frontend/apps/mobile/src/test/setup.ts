/**
 * Runs before every test file. The phone's features don't exist in tests, so
 * they are replaced: the encrypted storage by a plain in-memory map, the
 * notch / safe areas by zeros, and the API by tests/fakeApi.ts.
 */
import { savedStore } from '../features/stores/queries'
import i18n from '../i18n'
import { sessionToken } from '../lib/session'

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

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}))

beforeEach(async () => {
  // Every test starts as a fresh install: nothing saved, nobody logged in.
  sessionToken.set(null)
  savedStore.set(null)
  mockStorage.clear()
  jest.clearAllMocks()
  await i18n.changeLanguage('en')
})

export { mockStorage as stored }
