import type { Order, OrderSummary } from '@mondays/api'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { menu, placedOrder, checkoutQuoteFor, store } from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { useCart } from '../cart/cartStore'
import { useOrderSetup } from '../stores/orderSetup'
import { useRecentOrderIds } from './recentOrders'

const finished: Order = { ...placedOrder, status: 'completed', can_cancel: false }

const summary: OrderSummary = {
  public_id: placedOrder.public_id,
  number: placedOrder.number,
  status: 'accepted',
  fulfilment: 'delivery',
  store_name: store.name,
  placed_at: '2026-12-07T10:00:00Z',
  estimated_at: '2026-12-07T10:30:00Z', // 12:30 in Athens
  updated_at: '2026-12-07T10:05:00Z',
  currency: 'EUR',
  total: '10.50',
  item_names: ['3 × Φρέντο Εσπρέσο'],
}

function fakeApi({ recent = [] as OrderSummary[], loggedIn = false } = {}) {
  const recentRequests: string[] = []
  server.use(
    http.get('*/_allauth/browser/v1/auth/session', () =>
      loggedIn
        ? HttpResponse.json({
            status: 200,
            data: { user: { email: 'maria@example.com' }, methods: [] },
            meta: { is_authenticated: true },
          })
        : HttpResponse.json({ status: 401, data: { flows: [] }, meta: {} }, { status: 401 }),
    ),
    http.get('*/api/v1/stores/:slug/', () => HttpResponse.json(store)),
    http.get('*/api/v1/stores/:slug/menu/', () => HttpResponse.json(menu)),
    http.post('*/api/v1/orders/quote/', () => HttpResponse.json(checkoutQuoteFor([]))),
    http.get('*/api/v1/orders/recent/', ({ request }) => {
      recentRequests.push(new URL(request.url).search)
      return HttpResponse.json(recent)
    }),
    http.get('*/api/v1/orders/mine/', () =>
      HttpResponse.json({
        count: 1,
        next: null,
        previous: null,
        results: [{ ...summary, status: 'completed' }],
      }),
    ),
    http.get('*/api/v1/orders/:id/', () => HttpResponse.json(finished)),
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
    http.get('*/api/v1/accounts/addresses/', () => HttpResponse.json([])),
  )
  return { recentRequests }
}

beforeEach(async () => {
  useCart.getState().clear()
  useOrderSetup.setState({ fulfilment: 'delivery', storeSlug: 'syntagma', address: null })
  useRecentOrderIds.setState({ placed: [], dismissed: [] })
  await i18n.changeLanguage('en')
})

describe('the "your order" bubble', () => {
  it("shows a guest's order placed on this device, with its time", async () => {
    useRecentOrderIds.getState().remember(placedOrder.public_id)
    const { recentRequests } = fakeApi({ recent: [summary] })
    renderApp('/syntagma')

    const bubble = await screen.findByRole('link', { name: /Order #100245/ })
    expect(bubble).toHaveTextContent('Being prepared · arrives at 12:30')
    expect(bubble).toHaveAttribute('href', `/order/${placedOrder.public_id}`)
    expect(recentRequests[0]).toBe(`?ids=${placedOrder.public_id}`)
  })

  it('can be closed, and stays closed for that order', async () => {
    const user = userEvent.setup()
    fakeApi({ recent: [summary], loggedIn: true }) // found through the account
    renderApp('/syntagma')

    await user.click(await screen.findByRole('button', { name: 'Hide' }))

    expect(screen.queryByRole('link', { name: /Order #100245/ })).not.toBeInTheDocument()
    expect(useRecentOrderIds.getState().dismissed).toEqual([placedOrder.public_id])
  })

  it("is not shown on the order's own page", async () => {
    fakeApi({ recent: [summary], loggedIn: true })
    renderApp(`/order/${placedOrder.public_id}`)

    expect(await screen.findByText('Order #100245')).toBeInTheDocument() // the page itself
    expect(screen.queryByRole('link', { name: /Order #100245/ })).not.toBeInTheDocument()
  })
})

describe('my orders and ordering again', () => {
  it('shows the 2 latest orders, and all of them on request', async () => {
    const user = userEvent.setup()
    fakeApi({ loggedIn: true })
    const results = ['100003', '100002', '100001'].map((number) => ({
      ...summary,
      public_id: `00000000-0000-4000-8000-000000${number}`,
      number,
      status: 'completed' as const,
    }))
    server.use(
      http.get('*/api/v1/orders/mine/', () =>
        HttpResponse.json({ count: 3, next: null, previous: null, results }),
      ),
    )
    renderApp('/account')

    const list = await screen.findByRole('region', { name: 'My orders' })
    await waitFor(() => expect(list).toHaveTextContent('#100003'))
    expect(list).toHaveTextContent('#100002')
    expect(list).not.toHaveTextContent('#100001')

    await user.click(screen.getByRole('button', { name: 'All orders (3)' }))
    expect(list).toHaveTextContent('#100001')
  })

  it('lists my orders and repeats one, replacing the cart after asking', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    useCart.getState().addLine('syntagma', 'EUR', {
      productId: 1,
      name: 'Something else',
      summary: '',
      choices: [],
      unitPrice: 100,
      quantity: 5,
    })
    fakeApi({ loggedIn: true })
    const router = renderApp('/account')

    const list = await screen.findByRole('region', { name: 'My orders' })
    await waitFor(() => expect(list).toHaveTextContent('#100245 · ' + store.name))
    expect(list).toHaveTextContent('3 × Φρέντο Εσπρέσο')
    await user.click(screen.getByRole('button', { name: 'Order this again' }))

    expect(confirm).toHaveBeenCalled()
    expect(await screen.findByText(/We added 3 items to your cart/)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/syntagma')
    expect(useCart.getState().lines).toMatchObject([
      { productId: 1, summary: 'Medium', quantity: 3, unitPrice: 300 },
    ])
    confirm.mockRestore()
  })

  it('keeps the cart if the customer says no', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false)
    useCart.getState().addLine('syntagma', 'EUR', {
      productId: 1,
      name: 'Something else',
      summary: '',
      choices: [],
      unitPrice: 100,
      quantity: 5,
    })
    fakeApi()
    const router = renderApp(`/order/${placedOrder.public_id}`)

    await user.click(await screen.findByRole('button', { name: 'Order this again' }))

    expect(router.state.location.pathname).toBe(`/order/${placedOrder.public_id}`)
    expect(useCart.getState().lines[0]?.name).toBe('Something else')
  })

  it('asks for a store first when none is chosen', async () => {
    const user = userEvent.setup()
    useOrderSetup.setState({ fulfilment: null, storeSlug: null, address: null })
    fakeApi()
    const router = renderApp(`/order/${placedOrder.public_id}`)

    await user.click(await screen.findByRole('button', { name: 'Order this again' }))

    expect(router.state.location.pathname).toBe('/')
  })
})
