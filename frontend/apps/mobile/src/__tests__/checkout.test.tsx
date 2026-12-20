import AsyncStorage from '@react-native-async-storage/async-storage'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'
import { Alert } from 'react-native'

import { loadSavedCart } from '../features/cart/CartProvider'
import { CheckoutScreen } from '../features/checkout/CheckoutScreen'
import { OrderScreen } from '../features/orders/OrderScreen'
import { savedSetup } from '../features/stores/OrderSetup'
import { sessionToken } from '../lib/session'
import { fakeApi } from '../test/fakeApi'
import { home, order, profile, quoteFor, store, user } from '../test/fixtures'
import { renderScreen } from '../test/render'

const loggedIn = {
  'GET /_allauth/app/v1/auth/session': () => ({
    body: { status: 200, data: { user }, meta: { is_authenticated: true } },
  }),
  'GET /api/v1/accounts/me/': () => ({ body: profile }),
  'GET /api/v1/accounts/addresses/': () => ({ body: [home] }),
  'GET /api/v1/stores/': () => ({ body: [store] }),
  'POST /api/v1/orders/quote/': () => ({ body: quoteFor() }),
}

beforeEach(async () => {
  // Delivery to the saved "Home" address, one Freddo in the cart.
  savedSetup.set(
    JSON.stringify({
      fulfilment: 'delivery',
      storeSlug: 'mondays-tavros',
      address: {
        label: 'Ermou 10, Athina 105 63',
        latitude: 37.9757,
        longitude: 23.7339,
        street: 'Ermou',
        streetNumber: '10',
        city: 'Athina',
        postalCode: '105 63',
        savedAddressId: 7,
      },
    }),
  )
  await AsyncStorage.setItem(
    'mondays.cart',
    JSON.stringify({
      storeSlug: 'mondays-tavros',
      currency: 'EUR',
      lines: [
        {
          key: 'a',
          productId: 37,
          name: 'Freddo espresso',
          summary: '',
          choices: [],
          unitPrice: 230,
          quantity: 1,
          notes: 'Extra hot',
        },
      ],
    }),
  )
  await loadSavedCart()
})

describe('checkout', () => {
  it('needs an account', async () => {
    fakeApi({})
    await renderScreen(<CheckoutScreen />)

    expect(screen.getByText('Log in to place your order.')).toBeOnTheScreen()
  })

  it('places the order with the saved address details, then follows it', async () => {
    sessionToken.set('tok-123')
    const sent = fakeApi({
      ...loggedIn,
      'POST /api/v1/orders/': () => ({ status: 201, body: order }),
    })
    await renderScreen(<CheckoutScreen />)

    // Filled in from the account and the saved address.
    expect(await screen.findByDisplayValue('Maria P')).toBeOnTheScreen()
    expect(screen.getByDisplayValue('Papadopoulou')).toBeOnTheScreen()
    expect(screen.getByText('«Extra hot»')).toBeOnTheScreen() // the product's note
    await fireEvent.press(screen.getByRole('radio', { name: 'Card on delivery' }))
    await fireEvent.press(await screen.findByRole('button', { name: 'Place order · €2.30' }))

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/cart/placed/b5f0e2a4-order'))
    const placed = sent.find((r) => r.method === 'POST' && r.path === '/api/v1/orders/')
    expect(placed?.headers.get('X-Session-Token')).toBe('tok-123')
    expect(placed?.body).toMatchObject({
      store: 'mondays-tavros',
      fulfilment: 'delivery',
      payment_method: 'card_on_delivery',
      customer: { name: 'Maria P', phone: '+306912345678' },
      delivery_address: {
        street: 'Ermou',
        street_number: '10',
        floor: '2',
        doorbell_name: 'Papadopoulou',
      },
      save_address: false, // already saved
      lines: [{ product_id: 37, quantity: 1, choices: [], notes: 'Extra hot' }],
    })
    expect(placed?.body).not.toHaveProperty('turnstile_token') // the app has no bot check
    await waitFor(async () =>
      expect(JSON.parse((await AsyncStorage.getItem('mondays.cart'))!).lines).toEqual([]),
    )
  })

  it("shows the server's reason when the order can't be placed", async () => {
    sessionToken.set('tok-123')
    fakeApi({
      ...loggedIn,
      'POST /api/v1/orders/': () => ({
        status: 400,
        body: { code: 'store_closed', detail: 'The store just closed.', problems: [], lines: [] },
      }),
    })
    await renderScreen(<CheckoutScreen />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Place order · €2.30' }))

    expect(await screen.findByText('The store just closed.')).toBeOnTheScreen()
    expect(router.replace).not.toHaveBeenCalled()
  })
  it('says on the button how much is missing for the delivery minimum', async () => {
    sessionToken.set('tok-123')
    fakeApi({
      ...loggedIn,
      'POST /api/v1/orders/quote/': () => ({
        body: {
          ...quoteFor(),
          min_order_for_delivery: '5.00',
          amount_to_minimum: '2.70',
          problems: ['below_minimum'],
          can_checkout: false,
        },
      }),
    })
    await renderScreen(<CheckoutScreen />)

    const button = await screen.findByRole('button', { name: 'Minimum €5.00 · €2.70 to go' })
    expect(button).toBeDisabled()
    // The longer explanation stays above the button.
    expect(screen.getByText('Add €2.70 more for delivery (minimum order €5.00).')).toBeOnTheScreen()
  })
})

describe('stamp cards at checkout', () => {
  it('show the stamps collected and the ones this order adds', async () => {
    sessionToken.set('tok-123')
    fakeApi({
      ...loggedIn,
      'POST /api/v1/orders/quote/': () => ({
        body: {
          ...quoteFor(),
          stamp_cards: [
            {
              program_id: 1,
              name: "Monday's card",
              stamps: 4,
              stamps_required: 6,
              will_earn: 1,
              reward: 'none',
              reward_product: null,
              reward_amount: null,
            },
          ],
        },
      }),
    })
    await renderScreen(<CheckoutScreen />)

    expect(await screen.findByLabelText('4 of 6 stamps, +1 with this order')).toBeOnTheScreen()
    expect(screen.getByText('+1 stamp with this order')).toBeOnTheScreen()
  })
})

describe('the order screen', () => {
  it('shows the status with the promised time and the steps', async () => {
    fakeApi({ 'GET /api/v1/orders/b5f0e2a4-order/': () => ({ body: order }) })
    await renderScreen(<OrderScreen publicId="b5f0e2a4-order" />)

    expect(
      await screen.findByText("Monday's Tavros accepted your order and is preparing it."),
    ).toBeOnTheScreen()
    expect(screen.getByLabelText(/^Arrives around \d\d:\d\d$/)).toBeOnTheScreen()
    expect(screen.getByText('Order placed')).toBeOnTheScreen()
    expect(screen.getByText('Order #100042')).toBeOnTheScreen()
  })

  it('can be cancelled while the store has not answered', async () => {
    const pending = { ...order, status: 'pending', can_cancel: true, estimated_at: null }
    const sent = fakeApi({
      'GET /api/v1/orders/b5f0e2a4-order/': () => ({ body: pending }),
      'POST /api/v1/orders/b5f0e2a4-order/cancel/': () => ({
        body: { ...pending, status: 'cancelled', can_cancel: false },
      }),
    })
    // Confirm the "Cancel this order?" question.
    jest
      .spyOn(Alert, 'alert')
      .mockImplementation((_title, _message, buttons) => buttons?.[1]?.onPress?.())
    await renderScreen(<OrderScreen publicId="b5f0e2a4-order" />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Cancel order' }))

    expect(await screen.findByText('The order was cancelled.')).toBeOnTheScreen()
    expect(sent.some((r) => r.path === '/api/v1/orders/b5f0e2a4-order/cancel/')).toBe(true)
  })
})
