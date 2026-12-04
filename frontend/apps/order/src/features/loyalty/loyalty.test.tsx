import type { MyPoints, PointsInfo } from '@mondays/api'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { checkoutQuoteFor, placedOrder, store } from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { useCart } from '../cart/cartStore'
import { useCouponCode } from '../checkout/coupon'
import { useRecentOrderIds } from '../orders/recentOrders'
import { useOrderSetup } from '../stores/orderSetup'

const authenticated = {
  status: 200,
  data: { user: { email: 'maria@example.com' }, methods: [] },
  meta: { is_authenticated: true },
}

const program: NonNullable<MyPoints['program']> = {
  points_per_euro: '1.00',
  points_per_order: 0,
  welcome_bonus_points: 50,
  reward_points: 100,
  reward_value: '5.00',
  redeem_in_steps: true,
  min_points_to_redeem: 100,
  max_redeem_percent: 50,
  expire_after_inactive_months: 12,
  item_rules: [{ name: 'Every coffee', points_per_item: 10 }],
}

const myPoints: MyPoints = {
  program,
  balance: 240,
  balance_value: '12.00',
  member_code: 'K7QM-3XPA-9TRD',
  expires_on: '2027-12-01T10:00:00Z',
  history: [
    {
      kind: 'earn',
      points: 12,
      order_number: '100245',
      order_public_id: placedOrder.public_id,
      note: '',
      created_at: '2026-12-01T10:00:00Z',
    },
    {
      kind: 'adjust',
      points: -5,
      order_number: null,
      order_public_id: null,
      note: 'Correction',
      created_at: '2026-11-30T10:00:00Z',
    },
  ],
}

const pointsInfo: PointsInfo = {
  balance: 240,
  balance_value: '12.00',
  min_points_to_redeem: 100,
  redeem_from_amount: '10.00',
  redeemable_points: 204,
  redeemable_amount: '10.20',
  using: false,
  will_earn: 10,
  welcome_bonus: 50,
}

function fakeApi({ loggedIn = true, points = myPoints as MyPoints } = {}) {
  const quotes: boolean[] = [] // use_points sent with each quote
  const orders: Record<string, unknown>[] = []
  server.use(
    http.get('*/_allauth/browser/v1/auth/session', () =>
      loggedIn
        ? HttpResponse.json(authenticated)
        : HttpResponse.json({ status: 401, data: { flows: [] }, meta: {} }, { status: 401 }),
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
    http.get('*/api/v1/accounts/addresses/', () => HttpResponse.json([])),
    http.get('*/api/v1/loyalty/me/', () => HttpResponse.json(points)),
    http.get('*/api/v1/stores/:slug/', () => HttpResponse.json(store)),
    http.post('*/api/v1/orders/quote/', async ({ request }) => {
      const { use_points } = (await request.json()) as { use_points: boolean }
      quotes.push(use_points)
      const base = { subtotal: '20.40', delivery_fee: '0.00', total: '20.40' }
      if (!loggedIn) {
        return HttpResponse.json(
          checkoutQuoteFor([{ total: '20.40' }], {
            ...base,
            points: { ...pointsInfo, balance: null, balance_value: null, redeemable_points: 0 },
          }),
        )
      }
      return HttpResponse.json(
        checkoutQuoteFor([{ total: '20.40' }], {
          ...base,
          ...(use_points && {
            discounts: [{ source: 'points', code: '', description: '204 πόντοι', amount: '10.20' }],
            discount_total: '10.20',
            total: '10.20',
          }),
          points: { ...pointsInfo, using: use_points },
        }),
      )
    }),
    http.post('*/api/v1/orders/', async ({ request }) => {
      orders.push((await request.json()) as Record<string, unknown>)
      return HttpResponse.json(placedOrder, { status: 201 })
    }),
    // Before ":id", which would match these too.
    http.get('*/api/v1/orders/recent/', () => HttpResponse.json([])),
    http.get('*/api/v1/orders/mine/', () =>
      HttpResponse.json({ count: 0, next: null, previous: null, results: [] }),
    ),
    http.get('*/api/v1/orders/:id/', () => HttpResponse.json(placedOrder)),
  )
  return { quotes, orders }
}

beforeEach(async () => {
  useCouponCode.getState().clear()
  useRecentOrderIds.setState({ placed: [], dismissed: [] })
  useCart.getState().clear()
  useCart.getState().addLine('syntagma', 'EUR', {
    productId: 1,
    name: 'Freddo Espresso',
    summary: 'Medium',
    choices: [{ modifier_id: 102, children: [] }],
    unitPrice: 340,
    quantity: 6,
  })
  useOrderSetup.setState({ fulfilment: 'pickup', storeSlug: 'syntagma', address: null })
  await i18n.changeLanguage('en')
})

describe('points', () => {
  it('shows my points, member code and history on the account page', async () => {
    fakeApi()
    renderApp('/account')

    const section = await screen.findByRole('region', { name: 'My points' })
    expect(section).toHaveTextContent('240 points')
    expect(section).toHaveTextContent('Worth €12.00')
    expect(section).toHaveTextContent(
      '1 point per €1 · Every coffee: 10 points each · 100 points = €5.00',
    )
    expect(within(section).getByTitle('Member card')).toBeInTheDocument() // the QR code
    expect(section).toHaveTextContent('K7QM-3XPA-9TRD')
    expect(within(section).getByRole('link', { name: '#100245' })).toHaveAttribute(
      'href',
      `/order/${placedOrder.public_id}`,
    )
    expect(section).toHaveTextContent('+12')
  })

  it('shows no value while points can only be collected', async () => {
    fakeApi({ points: { ...myPoints, program: { ...program, reward_value: '0.00' } } })
    renderApp('/account')

    const section = await screen.findByRole('region', { name: 'My points' })
    expect(section).toHaveTextContent('240 points')
    expect(section).not.toHaveTextContent('Worth')
    expect(section).not.toHaveTextContent('100 points =')
  })

  it('hides points when no program is active', async () => {
    fakeApi({ points: { ...myPoints, program: null } })
    renderApp('/account')

    await screen.findByRole('region', { name: 'My orders' })
    expect(screen.queryByRole('region', { name: 'My points' })).not.toBeInTheDocument()
  })

  it('pays part of the order with points at checkout', async () => {
    const user = userEvent.setup()
    const { quotes, orders } = fakeApi()
    renderApp('/syntagma/checkout')

    expect(
      await screen.findByText('You earn 10 points with this order. Plus 50 welcome points!'),
    ).toBeInTheDocument()
    expect(screen.getByText('You have 240 points (€12.00)')).toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: 'Use 204 points (−€10.20)' }))

    const summary = screen.getByRole('region', { name: 'Your order' })
    await waitFor(() => expect(summary).toHaveTextContent('Points−€10.20'))
    expect(quotes.at(-1)).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Place order · €10.20' }))

    await waitFor(() => expect(orders).toHaveLength(1))
    expect(orders[0]).toMatchObject({ use_points: true })
  })

  it('explains from which amount points can be used', async () => {
    fakeApi()
    server.use(
      http.post('*/api/v1/orders/quote/', () =>
        HttpResponse.json(
          checkoutQuoteFor([{ total: '9.00' }], {
            points: { ...pointsInfo, redeemable_points: 0, redeemable_amount: '0.00' },
          }),
        ),
      ),
    )
    renderApp('/syntagma/checkout')

    expect(await screen.findByText('Points can be used on orders from €10.00.')).toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })

  it('invites guests to log in to earn', async () => {
    fakeApi({ loggedIn: false })
    renderApp('/syntagma/checkout')

    const invite = (await screen.findByText(/to earn 10 points with this order/)).closest('p')!
    expect(within(invite).getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      `/account/login?next=${encodeURIComponent('/syntagma/checkout')}`,
    )
  })

  it("shows the points an order earned on the order's page", async () => {
    server.use(
      http.get('*/api/v1/orders/:id/', () =>
        HttpResponse.json({ ...placedOrder, status: 'completed', points_earned: 60 }),
      ),
    )
    renderApp(`/order/${placedOrder.public_id}`)

    expect(await screen.findByText('You earned 60 points with this order!')).toBeInTheDocument()
  })
})
