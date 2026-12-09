import AsyncStorage from '@react-native-async-storage/async-storage'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'
import { Alert } from 'react-native'

import { loadSavedCart } from '../features/cart/CartProvider'
import { OrdersTab } from '../features/orders/OrdersTab'
import { savedSetup } from '../features/stores/OrderSetup'
import { sessionToken } from '../lib/session'
import { fakeApi } from '../test/fakeApi'
import { menu, order, user } from '../test/fixtures'
import { renderScreen } from '../test/render'

const summary = (number: string, status: string, publicId = `id-${number}`) => ({
  public_id: publicId,
  number,
  status,
  fulfilment: 'pickup',
  store_name: "Monday's Tavros",
  placed_at: '2026-12-09T10:00:00Z',
  estimated_at: null,
  updated_at: '2026-12-09T10:30:00Z',
  currency: 'EUR',
  total: '2.30',
  item_names: ['Freddo espresso'],
})

const loggedIn = {
  'GET /_allauth/app/v1/auth/session': () => ({
    body: { status: 200, data: { user }, meta: { is_authenticated: true } },
  }),
  'GET /api/v1/orders/mine/': () => ({
    body: {
      count: 2,
      next: null,
      previous: null,
      results: [summary('100043', 'accepted'), summary('100042', 'completed', 'b5f0e2a4-order')],
    },
  }),
}

async function savedCartLines() {
  return JSON.parse((await AsyncStorage.getItem('mondays.cart'))!).lines
}

/** Answers every question (Alert) with its last button: "OK" or "Order this again". */
function answerAlerts() {
  return jest
    .spyOn(Alert, 'alert')
    .mockImplementation((_title, _message, buttons) => buttons?.at(-1)?.onPress?.())
}

beforeEach(() => {
  sessionToken.set('tok-123')
  savedSetup.set(
    JSON.stringify({ fulfilment: 'pickup', storeSlug: 'mondays-tavros', address: null }),
  )
})

describe('the Orders tab', () => {
  it('asks to log in first', async () => {
    sessionToken.set(null)
    fakeApi({})
    await renderScreen(<OrdersTab />)

    expect(screen.getByRole('button', { name: 'Log in' })).toBeOnTheScreen()
  })

  it('lists the orders; tapping one follows it; only finished ones can be ordered again', async () => {
    fakeApi(loggedIn)
    await renderScreen(<OrdersTab />)

    expect(await screen.findByText("#100043 · Monday's Tavros")).toBeOnTheScreen()
    expect(screen.getByText('Being prepared')).toBeOnTheScreen()
    expect(screen.getByText('Completed')).toBeOnTheScreen()
    expect(screen.getAllByRole('button', { name: 'Order this again' })).toHaveLength(1)

    await fireEvent.press(screen.getByText("#100043 · Monday's Tavros"))
    expect(router.push).toHaveBeenCalledWith('/order/id-100043')
  })

  it("orders again: fills the cart from today's menu and opens it", async () => {
    fakeApi({
      ...loggedIn,
      'GET /api/v1/orders/b5f0e2a4-order/': () => ({ body: order }),
      'GET /api/v1/stores/mondays-tavros/menu/': () => ({
        body: {
          ...menu,
          categories: [
            { ...menu.categories[0]!, products: [{ ...menu.categories[0]!.products[0]!, id: 37 }] },
          ],
        },
      }),
    })
    const alert = answerAlerts()
    await renderScreen(<OrdersTab />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Order this again' }))

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/cart'))
    expect(alert).toHaveBeenCalledWith(
      'Order this again',
      "We added 1 item to your cart, at today's prices.",
      expect.anything(),
    )
    expect(await savedCartLines()).toEqual([
      expect.objectContaining({ productId: 37, quantity: 1, unitPrice: 230 }),
    ])
  })

  it('asks before replacing a cart that has items, and says what is no longer sold', async () => {
    await AsyncStorage.setItem(
      'mondays.cart',
      JSON.stringify({
        storeSlug: 'mondays-tavros',
        currency: 'EUR',
        lines: [
          {
            key: 'x',
            productId: 1,
            name: 'Old',
            summary: '',
            choices: [],
            unitPrice: 100,
            quantity: 3,
          },
        ],
      }),
    )
    await loadSavedCart()
    fakeApi({
      ...loggedIn,
      'GET /api/v1/orders/b5f0e2a4-order/': () => ({ body: order }), // a Freddo (id 37)…
      'GET /api/v1/stores/mondays-tavros/menu/': () => ({ body: menu }), // …that today's menu lacks
    })
    const alert = answerAlerts()
    await renderScreen(<OrdersTab />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Order this again' }))

    expect(alert).toHaveBeenCalledWith(
      'Order this again',
      expect.stringContaining('Your cart will be replaced'),
      expect.anything(),
    )
    await waitFor(() =>
      expect(alert).toHaveBeenLastCalledWith(
        'Order this again',
        'None of the items of this order are available right now.',
        expect.anything(),
      ),
    )
    expect(await savedCartLines()).toHaveLength(1) // nothing to add: the cart stays as it was
    expect(router.push).not.toHaveBeenCalledWith('/cart')
  })
})
