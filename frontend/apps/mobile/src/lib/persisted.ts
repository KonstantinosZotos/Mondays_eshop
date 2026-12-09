/**
 * A small value kept on the phone between launches (the login token, the
 * chosen store, the language), readable at once from memory.
 *
 * Screens don't subscribe to it: values they show live in React state
 * (SessionProvider, StoreChoiceProvider), because screens paused under another
 * screen can miss a subscription's change.
 *
 * It is stored with expo-secure-store: the phone's encrypted keychain
 * (Android Keystore / iOS Keychain). That matters for the login token, which
 * must not be readable by other apps; the other values are tiny, so one
 * storage for all keeps things simple.
 */
import * as SecureStore from 'expo-secure-store'

export function persisted(key: string) {
  let value: string | null = null

  return {
    /** Read the saved value once, at start-up (before the first screen). */
    async load(): Promise<string | null> {
      value = await SecureStore.getItemAsync(key)
      return value
    },
    get: (): string | null => value,
    set(next: string | null): void {
      value = next
      void (next === null ? SecureStore.deleteItemAsync(key) : SecureStore.setItemAsync(key, next))
    },
  }
}
