/**
 * Order notifications on this phone.
 *
 * The phone gives the app a push token (its "address" for notifications,
 * through Expo's push service); the app sends it to our server with the
 * customer's login, and the server notifies when an order changes. At logout
 * the token is removed again. See backend/apps/notifications/push.py.
 *
 * Expo Go (development) can't get a token for our app: that needs a real
 * build of the app with its EAS project id, so there these steps do nothing.
 */
import Constants from 'expo-constants'
import * as Device from 'expo-device'
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'

import { api } from './api'
import { persisted } from './persisted'

/** The token this phone registered, kept to remove it at logout. */
const registeredToken = persisted('mondays.pushToken')
/** Set once the customer answered "notify me?" (asked only once). */
export const askedForPush = persisted('mondays.pushAsked')

/** At start-up: how notifications look while the app is open, and the Android channel. */
export async function setUpNotifications(title: string): Promise<void> {
  await Promise.all([registeredToken.load(), askedForPush.load()])
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  })
  if (Platform.OS === 'android') {
    // The server sends to this channel ("orders"); Android shows its name in Settings.
    await Notifications.setNotificationChannelAsync('orders', {
      name: title,
      importance: Notifications.AndroidImportance.HIGH,
    })
  }
}

export async function pushPermission(): Promise<Notifications.PermissionStatus> {
  return (await Notifications.getPermissionsAsync()).status
}

/**
 * Whether the app can still ask. Not "undetermined": that's iPhones only;
 * Android reports a permission never asked for as "denied" (but askable).
 */
export async function canAskForPush(): Promise<boolean> {
  const { status, canAskAgain } = await Notifications.getPermissionsAsync()
  return status !== 'granted' && canAskAgain
}

/** Asks the phone's permission (iPhones show this question only once). */
export async function askPermission(): Promise<boolean> {
  return (await Notifications.requestPermissionsAsync()).granted
}

function projectId(): string | undefined {
  return Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId
}

/** Sends this phone's token to the server (when permission is granted). */
export async function registerPushToken(): Promise<void> {
  const id = projectId()
  // The iPhone simulator gets no notifications (Apple doesn't deliver there);
  // Android emulators with Google Play do.
  if (!id || (Platform.OS === 'ios' && !Device.isDevice)) return
  if ((await pushPermission()) !== 'granted') return
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id })
  const { response } = await api.POST('/api/v1/notifications/devices/', {
    body: { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' },
  })
  if (response.ok) registeredToken.set(token)
}

/** A failed registration never bothers the customer; in development it's logged. */
export function logPushError(error: unknown): void {
  if (__DEV__) console.warn('Push registration failed:', error)
}

/** At logout (while still logged in): this phone stops getting the account's notifications. */
export async function unregisterPushToken(): Promise<void> {
  const token = registeredToken.get()
  if (!token) return
  await api.POST('/api/v1/notifications/devices/remove/', { body: { token } }).catch(() => {})
  registeredToken.set(null)
}
