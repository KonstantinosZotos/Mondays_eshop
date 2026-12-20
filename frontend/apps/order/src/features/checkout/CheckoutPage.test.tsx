import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { checkoutQuoteFor, placedOrder, store } from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { type NewCartLine, useCart } from '../cart/cartStore'
import { useOrderSetup } from '../stores/orderSetup'
import { useCouponCode } from './coupon'

const freddoLine: NewCartLine = {
  productId: 1,
  name: 'Freddo Espresso',
  summary: 'Medium',
  choices: [{ modifier_id: 102, children: [] }],
  unitPrice: 300,
  quantity: 3,
  notes: 'Extra hot',
}

const ermou = {
  label: 'Ermou 10, Athina 105 63',
  latitude: 37.9757,
  longitude: 23.7339,
  street: 'Ermou',
  streetNumber: '10',
  city: 'Athina',
  postalCode: '105 63',
}

const savedErmou = {
  id: 3,
  label: '',
  street: 'Ermou',
  street_number: '10',
  floor: '4',
  doorbell_name: 'Zotos',
  city: 'Athina',
  postal_code: '10563', // written without the space: still the same address
  notes: '',
  latitude: 37.9757,
  longitude: 23.7339,
  is_default: true,
}

/** A logged-in customer with these saved addresses. */
function loggedIn(addresses: (typeof savedErmou)[]) {
  server.use(
    http.get('*/_allauth/browser/v1/auth/session', () =>
      HttpResponse.json({
        status: 200,
        data: {
          user: { display: 'Maria', email: 'maria@example.com', has_usable_password: true },
          methods: [],
        },
        meta: { is_authenticated: true },
      }),
    ),
    http.get('*/api/v1/accounts/me/', () =>
      HttpResponse.json({
        email: 'maria@example.com',
        first_name: 'Maria',
        last_name: 'P',
        phone: '+306912345678',
        preferred_language: 'en',
        marketing_opt_in: false,
        date_joined: '2026-12-01T10:00:00Z',
      }),
    ),
    http.get('*/api/v1/accounts/addresses/', () => HttpResponse.json(addresses)),
  )
}

const normalQuote = checkoutQuoteFor([{ total: '9.00' }], {
  subtotal: '9.00',
  delivery_fee: '1.50',
  total: '10.50',
})
const quotes: string[] = [] // the coupon code sent with each quote

/** Coupon SAVE1 takes 1.00 off; any other code is unknown. */
function quoteResponse(code: string) {
  if (!code) return normalQuote
  if (code === 'SAVE1') {
    return {
      ...normalQuote,
      discounts: [{ source: 'coupon', code, description: 'SAVE1 · 1 €', amount: '1.00' }],
      discount_total: '1.00',
      total: '9.50',
    }
  }
  return {
    ...normalQuote,
    coupon_error: { code: 'not_found', message: "This coupon doesn't exist." },
  }
}

function fakeApi(orderResponse: () => Response) {
  const orders: Record<string, unknown>[] = []
  quotes.length = 0
  server.use(
    http.get('*/api/v1/stores/:slug/', () => HttpResponse.json(store)),
    http.post('*/api/v1/orders/quote/', async ({ request }) => {
      const { coupon_code } = (await request.json()) as { coupon_code: string }
      quotes.push(coupon_code)
      return HttpResponse.json(quoteResponse(coupon_code))
    }),
    http.post('*/api/v1/orders/', async ({ request }) => {
      orders.push((await request.json()) as Record<string, unknown>)
      return orderResponse()
    }),
    // Before ":id", which would match "recent" too. Feeds the "your order" bubble.
    http.get('*/api/v1/orders/recent/', () => HttpResponse.json([])),
    http.get('*/api/v1/orders/:id/', () => HttpResponse.json(placedOrder)),
  )
  return orders
}

async function fillGuestDelivery(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Full name'), 'Maria P')
  await user.type(screen.getByLabelText('Email'), 'maria@example.com')
  await user.type(screen.getByLabelText('Mobile phone'), '6912345678')
  await user.type(screen.getByLabelText('Floor'), '2')
  await user.type(screen.getByLabelText('Name on the doorbell'), 'Papadopoulou')
}

describe('checkout', () => {
  beforeEach(async () => {
    useCouponCode.getState().clear()
    useCart.getState().clear()
    useCart.getState().addLine('syntagma', 'EUR', freddoLine)
    useOrderSetup.setState({ fulfilment: 'delivery', storeSlug: 'syntagma', address: ermou })
    await i18n.changeLanguage('en')
  })

  it('places a guest delivery order and shows its page', async () => {
    const user = userEvent.setup()
    const orders = fakeApi(() => HttpResponse.json(placedOrder, { status: 201 }))
    const router = renderApp('/syntagma/checkout')

    await fillGuestDelivery(user)
    expect(screen.getByText('«Extra hot»')).toBeInTheDocument() // the product's note
    await user.click(screen.getByLabelText('Card on delivery'))
    await user.type(screen.getByRole('textbox', { name: 'Order notes' }), 'No ice')
    await user.click(screen.getByRole('button', { name: 'Place order · €10.50' }))

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/order/${placedOrder.public_id}`),
    )
    expect(await screen.findByText('Thank you, Maria!')).toBeInTheDocument()
    expect(screen.getByText('Order #100245')).toBeInTheDocument()
    expect(useCart.getState().lines).toEqual([]) // the cart is emptied

    const sent = orders[0]
    expect(sent).toMatchObject({
      store: 'syntagma',
      fulfilment: 'delivery',
      payment_method: 'card_on_delivery',
      customer: { name: 'Maria P', email: 'maria@example.com', phone: '6912345678' },
      delivery_address: {
        street: 'Ermou',
        street_number: '10',
        floor: '2',
        doorbell_name: 'Papadopoulou',
      },
      notes: 'No ice',
      lines: [
        {
          product_id: 1,
          quantity: 3,
          choices: [{ modifier_id: 102, children: [] }],
          notes: 'Extra hot',
        },
      ],
      // Bot protection: the hidden field stays empty; no Turnstile key in tests.
      website: '',
      turnstile_token: '',
    })
    expect(sent.idempotency_key).toMatch(/^[0-9a-f-]{36}$/)
    expect(JSON.stringify(sent)).not.toContain('"price') // prices are never sent
  })

  it('says on the button how much is missing for the delivery minimum', async () => {
    fakeApi(() => HttpResponse.json(placedOrder, { status: 201 }))
    server.use(
      http.post('*/api/v1/orders/quote/', () =>
        HttpResponse.json({
          ...normalQuote,
          min_order_for_delivery: '15.00',
          amount_to_minimum: '4.50',
          problems: ['below_minimum'],
          can_checkout: false,
        }),
      ),
    )
    renderApp('/syntagma/checkout')

    expect(
      await screen.findByRole('button', { name: 'Minimum €15.00 · €4.50 to go' }),
    ).toBeDisabled()
    // The longer explanation stays above the button.
    expect(
      screen.getByText('Add €4.50 more for delivery (minimum order €15.00).'),
    ).toBeInTheDocument()
  })

  it('offers only "pay at the store" for pickup', async () => {
    useOrderSetup.setState({ fulfilment: 'pickup', storeSlug: 'syntagma', address: null })
    fakeApi(() => HttpResponse.json(placedOrder, { status: 201 }))
    renderApp('/syntagma/checkout')

    expect(await screen.findByLabelText('Pay at the store (cash or card)')).toBeChecked()
    expect(screen.queryByLabelText('Cash')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Floor')).not.toBeInTheDocument()
  })

  it('shows the field errors from the server next to the fields', async () => {
    const user = userEvent.setup()
    fakeApi(() =>
      HttpResponse.json({ customer: { phone: ['Enter a valid phone number.'] } }, { status: 400 }),
    )
    renderApp('/syntagma/checkout')

    await fillGuestDelivery(user)
    await user.click(screen.getByRole('button', { name: /Place order/ }))

    expect(await screen.findByText('Enter a valid phone number.')).toBeInTheDocument()
    expect(screen.getByLabelText('Mobile phone')).toHaveAttribute('aria-invalid', 'true')
  })

  it('explains why the order could not be placed, and keeps the cart', async () => {
    const user = userEvent.setup()
    fakeApi(() =>
      HttpResponse.json(
        {
          code: 'cart_not_orderable',
          detail: "Your cart can't be ordered as it is.",
          problems: ['unavailable_items'],
          lines: [{ index: 0, code: 'modifier_unavailable', message: 'Oat milk is out of stock.' }],
        },
        { status: 400 },
      ),
    )
    renderApp('/syntagma/checkout')

    await fillGuestDelivery(user)
    await user.click(screen.getByRole('button', { name: /Place order/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Oat milk is out of stock.')
    expect(useCart.getState().lines).toHaveLength(1)
  })

  it('explains when too many orders came from this connection', async () => {
    const user = userEvent.setup()
    fakeApi(() =>
      HttpResponse.json(
        { detail: 'Request was throttled. Expected available in 3600 seconds.' },
        { status: 429 },
      ),
    )
    renderApp('/syntagma/checkout')

    await fillGuestDelivery(user)
    await user.click(screen.getByRole('button', { name: /Place order/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many orders from this connection. Please try again later or call the store.',
    )
    expect(useCart.getState().lines).toHaveLength(1)
  })

  it('fills in the floor and doorbell of a saved address typed again', async () => {
    loggedIn([{ ...savedErmou }])
    fakeApi(() => HttpResponse.json(placedOrder, { status: 201 }))
    renderApp('/syntagma/checkout')

    expect(await screen.findByLabelText('Floor')).toHaveValue('4')
    expect(screen.getByLabelText('Name on the doorbell')).toHaveValue('Zotos')
    expect(screen.queryByLabelText('Save this address to my account')).not.toBeInTheDocument()
  })

  it('offers to save a new address, and sends the choice', async () => {
    const user = userEvent.setup()
    loggedIn([])
    const orders = fakeApi(() => HttpResponse.json(placedOrder, { status: 201 }))
    renderApp('/syntagma/checkout')

    expect(await screen.findByLabelText('Save this address to my account')).toBeChecked()
    await user.type(screen.getByLabelText('Floor'), '2')
    await user.type(screen.getByLabelText('Name on the doorbell'), 'Papadopoulou')
    await user.click(screen.getByRole('button', { name: /Place order/ }))

    await waitFor(() => expect(orders).toHaveLength(1))
    expect(orders[0]).toMatchObject({ save_address: true })
  })

  it('sends visitors with an empty cart back to the menu', async () => {
    useCart.getState().clear()
    fakeApi(() => HttpResponse.json(placedOrder, { status: 201 }))
    const router = renderApp('/syntagma/checkout')

    await waitFor(() => expect(router.state.location.pathname).toBe('/syntagma'))
  })

  it('applies a coupon, shows the discount and sends it with the order', async () => {
    const user = userEvent.setup()
    const orders = fakeApi(() => HttpResponse.json(placedOrder, { status: 201 }))
    const router = renderApp('/syntagma/checkout')

    await fillGuestDelivery(user)
    await user.click(screen.getByRole('button', { name: 'Have a coupon?' }))
    await user.type(screen.getByLabelText('Coupon code'), 'save1{Enter}') // Enter doesn't place the order

    expect(await screen.findByText('You save €1.00')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Your order' })).toHaveTextContent(
      'Coupon SAVE1−€1.00',
    )
    expect(orders).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Place order · €9.50' }))

    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/order\//))
    expect(orders[0]).toMatchObject({ coupon_code: 'SAVE1' })
    expect(useCouponCode.getState().code).toBe('') // used up by this order
  })

  it('explains a coupon that cannot be used, and orders without it', async () => {
    const user = userEvent.setup()
    const orders = fakeApi(() => HttpResponse.json(placedOrder, { status: 201 }))
    useCouponCode.getState().setCode('nope')
    renderApp('/syntagma/checkout')

    expect(await screen.findByRole('alert')).toHaveTextContent("This coupon doesn't exist.")
    await fillGuestDelivery(user)
    await user.click(screen.getByRole('button', { name: 'Place order · €10.50' }))

    await waitFor(() => expect(orders).toHaveLength(1))
    expect(orders[0]).toMatchObject({ coupon_code: '' })
    expect(useCouponCode.getState().code).toBe('NOPE') // kept: it wasn't used
  })

  it('picks up a coupon from a link', async () => {
    fakeApi(() => HttpResponse.json(placedOrder, { status: 201 }))
    const router = renderApp('/syntagma/checkout?coupon=save1')

    expect(await screen.findByText('You save €1.00')).toBeInTheDocument()
    expect(quotes).toContain('SAVE1')
    expect(router.state.location.search).toBe('') // removed from the address bar
  })
})
