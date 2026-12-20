import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'
import { Alert } from 'react-native'

import AccountTab from '../app/(tabs)/account'
import { AddressForm } from '../features/account/AddressForm'
import { DeleteAccountScreen } from '../features/account/DeleteAccountScreen'
import { RewardsTab } from '../features/loyalty/RewardsTab'
import { sessionToken } from '../lib/session'
import { fakeApi } from '../test/fakeApi'
import { home, profile, user } from '../test/fixtures'
import { renderScreen } from '../test/render'

const session = {
  'GET /_allauth/app/v1/auth/session': () => ({
    body: { status: 200, data: { user }, meta: { is_authenticated: true } },
  }),
}
const program = {
  points_per_euro: '1.00',
  points_per_order: 0,
  welcome_bonus_points: 0,
  reward_points: 70,
  reward_value: '2.00',
  redeem_in_steps: true,
  min_points_to_redeem: 70,
  max_redeem_percent: 50,
  expire_after_inactive_months: null,
  item_rules: [{ name: 'Coffee', points_per_item: 10 }],
}

/** Answers every question (Alert) with its last button ("Delete", "OK"...). */
function answerAlerts() {
  return jest
    .spyOn(Alert, 'alert')
    .mockImplementation((_title, _message, buttons) => buttons?.at(-1)?.onPress?.())
}

describe('rewards', () => {
  it('explains how they work to logged-out visitors', async () => {
    fakeApi({
      'GET /api/v1/loyalty/program/': () => ({
        body: {
          program,
          stamp_cards: [
            {
              name: 'Coffee card',
              stamps_required: 8,
              stamps_per_item: 1,
              earn_with: [],
              rewards: ['Freddo espresso'],
            },
          ],
        },
      }),
    })
    await renderScreen(<RewardsTab />)

    expect(
      await screen.findByText(/1 point per €1 · Coffee: 10 points each · 70 points = €2.00/),
    ).toBeOnTheScreen()
    expect(
      screen.getByText('Coffee card: Collect 8 stamps for a free Freddo espresso'),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Log in' })).toBeOnTheScreen()
  })

  it('shows the member card, points with history, and stamp cards', async () => {
    sessionToken.set('tok-123')
    fakeApi({
      ...session,
      'GET /api/v1/loyalty/me/': () => ({
        body: {
          program,
          balance: 120,
          balance_value: '2.00',
          member_code: 'MDY-4821-7730',
          expires_on: null,
          points_to_next_reward: 20,
          history: [
            {
              kind: 'earn',
              points: 30,
              order_number: '100042',
              order_public_id: 'x',
              note: '',
              created_at: '2026-12-09T10:00:00Z',
            },
          ],
          history_count: 1,
          stamp_cards: [
            {
              program_id: 1,
              name: 'Coffee card',
              stamps: 3,
              stamps_required: 8,
              rewards: ['Freddo espresso'],
              valid_until: null,
              expires_on: null,
            },
          ],
        },
      }),
    })
    await renderScreen(<RewardsTab />)

    expect(await screen.findByText('MDY-4821-7730')).toBeOnTheScreen()
    expect(screen.getByText('120 points')).toBeOnTheScreen()
    expect(screen.getByText('20 more points for €2.00')).toBeOnTheScreen()
    expect(screen.getByText('Order · #100042')).toBeOnTheScreen()
    expect(screen.getByText('+30')).toBeOnTheScreen()
    expect(screen.getByLabelText('3 of 8 stamps')).toBeOnTheScreen()
  })

  it('shows new stamps when pulled down, without restarting the app', async () => {
    sessionToken.set('tok-123')
    let stamps = 3
    fakeApi({
      ...session,
      'GET /api/v1/loyalty/me/': () => ({
        body: {
          program: null,
          balance: 0,
          balance_value: '0.00',
          member_code: 'MDY-4821-7730',
          expires_on: null,
          points_to_next_reward: null,
          history: [],
          history_count: 0,
          stamp_cards: [
            {
              program_id: 1,
              name: 'Coffee card',
              stamps,
              stamps_required: 8,
              rewards: ['Freddo espresso'],
              valid_until: null,
              expires_on: null,
            },
          ],
        },
      }),
    })
    await renderScreen(<RewardsTab />)
    expect(await screen.findByLabelText('3 of 8 stamps')).toBeOnTheScreen()

    stamps = 5 // the store completed an order meanwhile
    await fireEvent(refreshControl(), 'refresh') // the pull down

    expect(await screen.findByLabelText('5 of 8 stamps')).toBeOnTheScreen()
  })
})

type Node = NonNullable<typeof screen.root>

/** The tab page's pull-to-refresh (React Native's jest mock keeps no testID on it). */
function refreshControl(): Node {
  const find = (node: Node): Node | undefined => {
    if (node.type === 'RCTRefreshControl') return node
    for (const child of node.children) {
      if (typeof child !== 'string') {
        const found = find(child)
        if (found) return found
      }
    }
    return undefined
  }
  const found = screen.root && find(screen.root)
  if (!found) throw new Error('no RefreshControl on the screen')
  return found
}

describe('the Account tab', () => {
  beforeEach(() => sessionToken.set('tok-123'))

  it('saves changed details', async () => {
    const sent = fakeApi({
      ...session,
      'GET /api/v1/accounts/me/': () => ({ body: profile }),
      'GET /api/v1/accounts/addresses/': () => ({ body: [] }),
      'PATCH /api/v1/accounts/me/': ({ body }) => ({ body: { ...profile, ...(body as object) } }),
    })
    await renderScreen(<AccountTab />)

    await fireEvent.changeText(await screen.findByLabelText('Mobile phone'), '6999999999')
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Saved.')).toBeOnTheScreen()
    expect(sent.find((r) => r.method === 'PATCH')?.body).toEqual({
      first_name: 'Maria',
      last_name: 'P',
      phone: '6999999999',
    })
  })

  it('deletes a saved address after asking', async () => {
    const sent = fakeApi({
      ...session,
      'GET /api/v1/accounts/me/': () => ({ body: profile }),
      'GET /api/v1/accounts/addresses/': () => ({ body: [home] }),
      'DELETE /api/v1/accounts/addresses/7/': () => ({ status: 204, body: null }),
    })
    answerAlerts()
    await renderScreen(<AccountTab />)

    expect(await screen.findByText('Floor 2 · Papadopoulou')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(sent.some((r) => r.method === 'DELETE')).toBe(true))
  })

  it('adds an address found with the search', async () => {
    const sent = fakeApi({
      ...session,
      'GET /api/v1/accounts/addresses/': () => ({ body: [] }),
      'GET /api/v1/places/suggestions/': () => ({
        body: [
          { id: 'ChIJ-kremou-6-id', main_text: 'Kremou 6', secondary_text: 'Kallithea, Greece' },
        ],
      }),
      'GET /api/v1/places/ChIJ-kremou-6-id/': () => ({
        body: {
          label: 'Kremou 6, Kallithea 176 76, Greece',
          latitude: 37.958,
          longitude: 23.7,
          street: 'Kremou',
          street_number: '6',
          city: 'Kallithea',
          postal_code: '176 76',
        },
      }),
      'POST /api/v1/accounts/addresses/': () => ({ status: 201, body: home }),
    })
    await renderScreen(<AddressForm id="new" />)

    await fireEvent.changeText(await screen.findByLabelText('Address'), 'kremou 6')
    await fireEvent.press(await screen.findByText('Kremou 6'))
    await fireEvent.changeText(screen.getByLabelText('Floor'), '1')
    await fireEvent.changeText(screen.getByLabelText('Name on the doorbell'), 'Zotos')
    await fireEvent.press(screen.getByRole('button', { name: 'Save address' }))

    await waitFor(() => expect(router.back).toHaveBeenCalled())
    expect(sent.find((r) => r.method === 'POST')?.body).toMatchObject({
      street: 'Kremou',
      street_number: '6',
      floor: '1',
      doorbell_name: 'Zotos',
      latitude: 37.958,
      longitude: 23.7,
    })
  })
})

describe('deleting the account', () => {
  beforeEach(() => sessionToken.set('tok-123'))

  it('says when the password is wrong', async () => {
    fakeApi({
      ...session,
      'POST /api/v1/accounts/me/delete/': () => ({
        status: 400,
        body: { password: ['Incorrect password.'] },
      }),
    })
    answerAlerts()
    await renderScreen(<DeleteAccountScreen />)

    await fireEvent.changeText(screen.getByLabelText('Confirm with your password'), 'nope')
    await fireEvent.press(screen.getByRole('button', { name: 'Delete permanently' }))

    expect(await screen.findByText('Incorrect password.')).toBeOnTheScreen()
    expect(sessionToken.get()).toBe('tok-123')
  })

  it('deletes it and logs out', async () => {
    const sent = fakeApi({
      ...session,
      'POST /api/v1/accounts/me/delete/': () => ({ status: 204, body: null }),
    })
    const alert = answerAlerts()
    await renderScreen(<DeleteAccountScreen />)

    await fireEvent.changeText(
      screen.getByLabelText('Confirm with your password'),
      'right-password',
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Delete permanently' }))

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Your account was deleted.'))
    expect(sent.find((r) => r.path === '/api/v1/accounts/me/delete/')?.body).toEqual({
      password: 'right-password',
    })
    expect(sessionToken.get()).toBeNull()
  })
})
