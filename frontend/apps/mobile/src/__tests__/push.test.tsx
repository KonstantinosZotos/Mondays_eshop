import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import * as Notifications from 'expo-notifications'

import AccountTab from '../app/(tabs)/account'
import { PushPrompt } from '../features/orders/PushPrompt'
import { askedForPush } from '../lib/push'
import { sessionToken } from '../lib/session'
import { fakeApi } from '../test/fakeApi'
import { profile, user } from '../test/fixtures'
import { renderScreen } from '../test/render'

// A real phone, in a build with our EAS project (Expo Go has none).
jest.mock('expo-device', () => ({ isDevice: true }))
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { eas: { projectId: 'test-project' } } } },
}))
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[abcdefghij0123456789]' })),
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  AndroidImportance: { HIGH: 4 },
}))

// As the phone reports it: Android says "denied" (but askable) for never asked.
const permission = (status: string, canAskAgain = true) => ({
  status,
  granted: status === 'granted',
  canAskAgain,
})
const notifications = jest.mocked(Notifications)

const session = {
  'GET /_allauth/app/v1/auth/session': () => ({
    body: { status: 200, data: { user }, meta: { is_authenticated: true } },
  }),
}

beforeEach(() => {
  askedForPush.set(null)
  sessionToken.set('tok-123')
})

describe('asking to notify, after an order', () => {
  it('asks once; "yes" asks the phone, then registers it with the server', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission('undetermined') as never)
    notifications.requestPermissionsAsync.mockResolvedValue(permission('granted') as never)
    // After "yes", the phone reports the permission as granted.
    const sent = fakeApi({
      ...session,
      'POST /api/v1/notifications/devices/': () => ({ status: 204, body: null }),
    })
    await renderScreen(<PushPrompt />)

    notifications.getPermissionsAsync.mockResolvedValue(permission('granted') as never)
    await fireEvent.press(await screen.findByRole('button', { name: 'Yes, notify me' }))

    expect(await screen.findByText(/We'll notify you about your order/)).toBeOnTheScreen()
    await waitFor(() =>
      expect(sent.find((r) => r.path === '/api/v1/notifications/devices/')?.body).toEqual({
        token: 'ExponentPushToken[abcdefghij0123456789]',
        platform: 'ios',
      }),
    )
    expect(askedForPush.get()).toBe('yes')
  })

  it('"not now" closes it for good, without asking the phone', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission('undetermined') as never)
    fakeApi(session)
    await renderScreen(<PushPrompt />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Not now' }))

    expect(screen.queryByText(/Get a notification/)).toBeNull()
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled()
    expect(askedForPush.get()).toBe('yes')
  })

  it('is shown on Android, where a permission never asked for reads "denied"', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission('denied', true) as never)
    fakeApi(session)
    await renderScreen(<PushPrompt />)

    expect(await screen.findByRole('button', { name: 'Yes, notify me' })).toBeOnTheScreen()
  })

  it("isn't shown when the phone already refused for good", async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission('denied', false) as never)
    fakeApi(session)
    await renderScreen(<PushPrompt />)

    await waitFor(() => expect(notifications.getPermissionsAsync).toHaveBeenCalled())
    expect(screen.queryByText(/Get a notification/)).toBeNull()
  })
})

describe('logging in and out', () => {
  it('registers the phone when logged in, and removes it at logout', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission('granted') as never)
    const sent = fakeApi({
      ...session,
      'GET /api/v1/accounts/me/': () => ({ body: profile }),
      'GET /api/v1/accounts/addresses/': () => ({ body: [] }),
      'POST /api/v1/notifications/devices/': () => ({ status: 204, body: null }),
      'POST /api/v1/notifications/devices/remove/': () => ({ status: 204, body: null }),
      'DELETE /_allauth/app/v1/auth/session': () => ({ status: 401, body: { status: 401 } }),
    })
    await renderScreen(<AccountTab />)

    await waitFor(() =>
      expect(sent.some((r) => r.path === '/api/v1/notifications/devices/')).toBe(true),
    )
    await fireEvent.press(await screen.findByRole('button', { name: 'Log out' }))

    await waitFor(() => expect(sessionToken.get()).toBeNull())
    const removed = sent.find((r) => r.path === '/api/v1/notifications/devices/remove/')
    expect(removed?.body).toEqual({ token: 'ExponentPushToken[abcdefghij0123456789]' })
    expect(removed?.headers.get('X-Session-Token')).toBe('tok-123') // removed while still logged in
  })
})
