import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { placedOrder, quoteFor, store } from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { type NewCartLine, useCart } from '../cart/cartStore'
import { useOrderSetup } from '../stores/orderSetup'

const freddoLine: NewCartLine = {
  productId: 1,
  name: 'Freddo Espresso',
  summary: 'Medium',
  choices: [{ modifier_id: 102, children: [] }],
  unitPrice: 300,
  quantity: 3,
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

function fakeApi(orderResponse: () => Response) {
  const orders: Record<string, unknown>[] = []
  server.use(
    http.get('*/api/v1/stores/:slug/', () => HttpResponse.json(store)),
    http.post('*/api/v1/stores/:slug/cart/quote/', () =>
      HttpResponse.json(
        quoteFor([{ total: '9.00' }], { subtotal: '9.00', delivery_fee: '1.50', total: '10.50' }),
      ),
    ),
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
      lines: [{ product_id: 1, quantity: 3, choices: [{ modifier_id: 102, children: [] }] }],
    })
    expect(sent.idempotency_key).toMatch(/^[0-9a-f-]{36}$/)
    expect(JSON.stringify(sent)).not.toContain('"price') // prices are never sent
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
})
