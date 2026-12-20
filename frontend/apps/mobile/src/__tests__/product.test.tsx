import AsyncStorage from '@react-native-async-storage/async-storage'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import { CartScreen } from '../features/cart/CartScreen'
import { loadSavedCart } from '../features/cart/CartProvider'
import { ProductScreen } from '../features/menu/ProductScreen'
import { savedSetup } from '../features/stores/OrderSetup'
import { fakeApi } from '../test/fakeApi'
import { menuWithOptions, store } from '../test/fixtures'
import { renderScreen } from '../test/render'

const pickup = JSON.stringify({ fulfilment: 'pickup', storeSlug: 'mondays-tavros', address: null })
const routes = {
  'GET /api/v1/stores/': () => ({ body: [store] }),
  'GET /api/v1/stores/mondays-tavros/menu/': () => ({ body: menuWithOptions }),
}

async function savedCart() {
  return JSON.parse((await AsyncStorage.getItem('mondays.cart'))!)
}

describe('choosing options', () => {
  beforeEach(() => savedSetup.set(pickup))

  it('needs the required size first, then adds the choices and price to the cart', async () => {
    fakeApi(routes)
    await renderScreen(<ProductScreen productId={37} />)

    const add = await screen.findByRole('button', { name: /Add/ })
    expect(add).toBeDisabled()
    expect(screen.getByText('Choose: Size')).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('radio', { name: 'XLarge, +€1.00' }))
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Syrup, +€0.30' }))
    // Syrup opens its flavours, with Caramel already chosen.
    expect(screen.getByRole('radio', { name: 'Caramel' })).toBeChecked()
    await fireEvent.press(screen.getByRole('button', { name: 'More' }))
    await fireEvent.changeText(screen.getByLabelText('Notes'), ' No ice  ')

    // (2.30 + 1.00 + 0.30) × 2
    await fireEvent.press(screen.getByRole('button', { name: 'Add · €7.20' }))

    expect(router.back).toHaveBeenCalled()
    await waitFor(async () =>
      expect((await savedCart()).lines).toEqual([
        expect.objectContaining({
          productId: 37,
          quantity: 2,
          unitPrice: 360,
          summary: 'XLarge, Syrup (Caramel)',
          notes: 'No ice',
          choices: [
            { modifier_id: 14, children: [] },
            { modifier_id: 21, children: [{ modifier_id: 30, children: [] }] },
          ],
        }),
      ]),
    )
  })

  it('allows no more extras than the group says', async () => {
    fakeApi(routes)
    await renderScreen(<ProductScreen productId={37} />)

    await fireEvent.press(await screen.findByRole('checkbox', { name: 'Oat milk, +€0.50' }))
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Syrup, +€0.30' }))

    expect(screen.getByRole('checkbox', { name: 'Oat milk, +€0.50' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Syrup, +€0.30' })).toBeChecked()
    // Up to 2: the third extra can't be added until one is removed.
    expect(screen.getByRole('checkbox', { name: 'Cream, +€0.40' })).toBeDisabled()
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Oat milk, +€0.50' }))
    expect(screen.getByRole('checkbox', { name: 'Cream, +€0.40' })).toBeEnabled()
  })

  it("can't add when the store is closed", async () => {
    fakeApi({
      ...routes,
      'GET /api/v1/stores/': () => ({ body: [{ ...store, status: 'closed' }] }),
    })
    await renderScreen(<ProductScreen productId={37} />)

    expect(await screen.findByRole('button', { name: 'The store is closed' })).toBeDisabled()
  })
})

describe('the cart screen', () => {
  beforeEach(async () => {
    savedSetup.set(pickup)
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
            summary: 'XLarge',
            choices: [],
            unitPrice: 330,
            quantity: 2,
          },
          {
            key: 'b',
            productId: 99,
            name: 'Old cookie',
            summary: '',
            choices: [],
            unitPrice: 150,
            quantity: 1,
          },
        ],
      }),
    )
    await loadSavedCart()
  })

  it("shows the server's totals with the discount, and lines the store can't sell", async () => {
    const sent = fakeApi({
      'POST /api/v1/orders/quote/': () => ({
        body: {
          currency: 'EUR',
          lines: [
            {
              index: 0,
              product_id: 37,
              quantity: 2,
              name: 'Freddo espresso',
              unit_price: '3.30',
              total: '6.60',
              error_code: null,
              error_message: null,
            },
            {
              index: 1,
              product_id: 99,
              quantity: 1,
              name: null,
              unit_price: null,
              total: null,
              error_code: 'unavailable',
              error_message: 'No longer on the menu.',
            },
          ],
          subtotal: '6.60',
          discounts: [
            {
              source: 'automatic',
              code: '',
              description: 'E-shop discount',
              amount: '0.66',
              products: [],
            },
          ],
          discount_total: '0.66',
          delivery_fee: '0.00',
          total: '5.94',
          min_order_for_delivery: '0.00',
          amount_to_minimum: '0.00',
          coupon_error: null,
          points: null,
          stamp_cards: [],
          problems: [],
          can_checkout: false,
        },
      }),
    })
    await renderScreen(<CartScreen />)

    expect(await screen.findByText('€5.94')).toBeOnTheScreen()
    expect(screen.getByText('E-shop discount')).toBeOnTheScreen()
    expect(screen.getByText('−€0.66')).toBeOnTheScreen()
    expect(screen.getByText('No longer on the menu.')).toBeOnTheScreen()
    expect(sent[0]?.body).toMatchObject({
      store: 'mondays-tavros',
      fulfilment: 'pickup',
      lines: [
        { product_id: 37, quantity: 2 },
        { product_id: 99, quantity: 1 },
      ],
    })

    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }))
    await waitFor(async () => expect((await savedCart()).lines).toHaveLength(1))
  })
})
