import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import i18n from 'i18next'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'

import { checkoutQuoteFor } from '../../test/fixtures'
import { server } from '../../test/server'
import { useOrderSetup } from '../stores/orderSetup'
import { CartPanel } from './CartPanel'
import { type NewCartLine, useCart } from './cartStore'

const freddoLine: NewCartLine = {
  productId: 1,
  name: 'Freddo Espresso',
  summary: 'Medium',
  choices: [{ modifier_id: 102, children: [] }],
  unitPrice: 300,
  quantity: 1,
}

function renderCart() {
  const router = createMemoryRouter([{ path: '*', element: <CartPanel storeSlug="syntagma" /> }])
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

/** Answers quotes with `respond`, and records the request bodies. */
function fakeQuote(respond: (body: { lines: unknown[] }) => object) {
  const requests: Array<{ fulfilment: string; lines: unknown[] }> = []
  server.use(
    http.post('*/api/v1/orders/quote/', async ({ request }) => {
      const body = (await request.json()) as { fulfilment: string; lines: unknown[] }
      requests.push(body)
      return HttpResponse.json(respond(body))
    }),
  )
  return requests
}

describe('CartPanel', () => {
  beforeEach(async () => {
    useCart.getState().clear()
    useOrderSetup.setState({ fulfilment: 'delivery', storeSlug: 'syntagma', address: null })
    await i18n.changeLanguage('en')
  })

  it('shows the server totals and how far the cart is from the delivery minimum', async () => {
    useCart.getState().addLine('syntagma', 'EUR', freddoLine)
    const requests = fakeQuote(() =>
      checkoutQuoteFor([{ total: '3.00' }], {
        delivery_fee: '1.50',
        total: '4.50',
        min_order_for_delivery: '8.00',
        amount_to_minimum: '5.00',
        problems: ['below_minimum'],
        can_checkout: false,
      }),
    )
    renderCart()

    expect(await screen.findByText('€4.50')).toBeInTheDocument()
    expect(
      screen.getByText('Add €5.00 more for delivery (minimum order €8.00).'),
    ).toBeInTheDocument()
    // The button says the same thing in short.
    expect(screen.getByRole('button', { name: 'Minimum €8.00 · €5.00 to go' })).toBeDisabled()
    expect(requests[0]).toMatchObject({
      store: 'syntagma',
      fulfilment: 'delivery',
      coupon_code: '', // a coupon code is only applied at checkout
      lines: [{ product_id: 1, quantity: 1, choices: [{ modifier_id: 102, children: [] }] }],
    })
  })

  it('shows the automatic discount in the totals', async () => {
    useCart.getState().addLine('syntagma', 'EUR', freddoLine)
    fakeQuote(() =>
      checkoutQuoteFor([{ total: '3.00' }], {
        discounts: [
          { source: 'automatic', code: '', description: 'E-shop discount', amount: '0.30' },
        ],
        discount_total: '0.30',
        total: '2.70',
      }),
    )
    renderCart()

    expect(await screen.findByText('E-shop discount')).toBeInTheDocument()
    expect(screen.getByText('−€0.30')).toBeInTheDocument()
    expect(screen.getByText('€2.70')).toBeInTheDocument()
  })

  it('flags a line that can no longer be ordered, and removes it', async () => {
    const user = userEvent.setup()
    useCart.getState().addLine('syntagma', 'EUR', freddoLine)
    fakeQuote((body) =>
      body.lines.length
        ? checkoutQuoteFor([{ error: 'Freddo Espresso is out of stock.' }])
        : checkoutQuoteFor([]),
    )
    renderCart()

    expect(await screen.findByRole('alert')).toHaveTextContent('out of stock')
    await user.click(screen.getByRole('button', { name: 'Remove' }))

    expect(screen.getByText('Your cart is empty.')).toBeInTheDocument()
  })

  it('asks for a new quote when the quantity changes', async () => {
    const user = userEvent.setup()
    useCart.getState().addLine('syntagma', 'EUR', freddoLine)
    const requests = fakeQuote(() => checkoutQuoteFor([{ total: '3.00' }]))
    renderCart()

    await screen.findByRole('button', { name: 'Checkout' })
    await user.click(screen.getByRole('button', { name: 'More' }))

    await waitFor(() =>
      expect(requests.at(-1)?.lines).toEqual([expect.objectContaining({ quantity: 2 })]),
    )
  })
})
