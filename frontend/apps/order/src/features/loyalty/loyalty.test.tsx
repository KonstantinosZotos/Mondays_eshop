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
  points_to_next_reward: 60,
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
  history_count: 2,
  stamp_cards: [],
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

  it('shows the latest 3 changes, and all of them on request', async () => {
    const user = userEvent.setup()
    const row = (note: string) => ({
      kind: 'adjust' as const,
      points: 1,
      order_number: null,
      order_public_id: null,
      note,
      created_at: '2026-12-01T10:00:00Z',
    })
    fakeApi({
      points: { ...myPoints, history: [row('C'), row('B'), row('A')], history_count: 12 },
    })
    server.use(
      http.get('*/api/v1/loyalty/me/history/', ({ request }) => {
        const page = new URL(request.url).searchParams.get('page')
        const notes =
          page === '2' ? ['2-1', '2-2'] : ['C', 'B', 'A', 'x', 'x', 'x', 'x', 'x', 'x', 'x']
        return HttpResponse.json({ count: 12, next: null, previous: null, results: notes.map(row) })
      }),
    )
    renderApp('/account')

    const section = await screen.findByRole('region', { name: 'My points' })
    expect(within(section).getAllByRole('listitem')).toHaveLength(3)
    expect(section).toHaveTextContent('60 more points for €5.00')

    await user.click(within(section).getByRole('button', { name: 'All history (12)' }))
    await waitFor(() => expect(within(section).getAllByRole('listitem')).toHaveLength(10))
    await user.click(within(section).getByRole('button', { name: /Older/ }))
    await waitFor(() => expect(section).toHaveTextContent('2-2'))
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

describe('stamp cards', () => {
  const card = {
    program_id: 1,
    name: 'Coffee card',
    stamps: 3,
    stamps_required: 3,
    will_earn: 5,
    reward: 'applied' as const,
    reward_amount: '3.40',
    reward_product: 'Freddo Espresso',
  }

  function fakeQuote() {
    const saved: number[][] = []
    server.use(
      http.post('*/api/v1/orders/quote/', async ({ request }) => {
        const { save_stamp_cards } = (await request.json()) as { save_stamp_cards: number[] }
        saved.push(save_stamp_cards)
        const keep = save_stamp_cards.includes(1)
        return HttpResponse.json(
          checkoutQuoteFor([{ total: '20.40' }], {
            subtotal: '20.40',
            total: keep ? '20.40' : '17.00',
            discount_total: keep ? '0.00' : '3.40',
            discounts: keep
              ? []
              : [
                  {
                    source: 'stamp_reward',
                    code: '',
                    description: 'Coffee card: Freddo Espresso',
                    amount: '3.40',
                  },
                ],
            stamp_cards: [keep ? { ...card, reward: 'saved', will_earn: 6 } : card],
          }),
        )
      }),
    )
    return saved
  }

  it('applies a full card automatically, and keeps it for later on request', async () => {
    const user = userEvent.setup()
    const { orders } = fakeApi()
    const saved = fakeQuote()
    renderApp('/syntagma/checkout')

    const box = await screen.findByRole('region', { name: 'Coffee card' })
    expect(box).toHaveTextContent('🎁 Free Freddo Espresso from your card (−€3.40)')
    expect(box).toHaveTextContent('+5 stamps with this order')
    // The reward resets the card: 0 left over, and this order adds 3 of its 5 to the next card
    expect(
      within(box).getByRole('img', { name: '0 of 3 stamps, +3 with this order' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Your order' })).toHaveTextContent(
      'Coffee card: Freddo Espresso−€3.40',
    )

    await user.click(within(box).getByRole('button', { name: 'Not now, keep it' }))
    expect(
      await within(box).findByText('Your reward is waiting: a free Freddo Espresso'),
    ).toBeVisible()
    expect(saved.at(-1)).toEqual([1])

    await user.click(screen.getByRole('button', { name: 'Place order · €20.40' }))
    await waitFor(() => expect(orders).toHaveLength(1))
    expect(orders[0]).toMatchObject({ save_stamp_cards: [1] })
  })

  it('colours the stamps this order adds', async () => {
    fakeApi()
    server.use(
      http.post('*/api/v1/orders/quote/', () =>
        HttpResponse.json(
          checkoutQuoteFor([{ total: '3.40' }], {
            stamp_cards: [{ ...card, stamps: 1, stamps_required: 6, will_earn: 1, reward: 'none' }],
          }),
        ),
      ),
    )
    renderApp('/syntagma/checkout')

    const dots = await screen.findByRole('img', { name: '1 of 6 stamps, +1 with this order' })
    const circles = Array.from(dots.children)
    expect(circles.map((c) => c.className.match(/bg-(cocoa-500|brand-500|white)/)?.[1])).toEqual([
      'cocoa-500',
      'brand-500',
      'white',
      'white',
      'white',
      'white',
    ])
  })

  it('shows my stamp cards on the account page', async () => {
    fakeApi({
      points: {
        ...myPoints,
        stamp_cards: [
          {
            program_id: 1,
            name: 'Coffee card',
            stamps: 2,
            stamps_required: 3,
            rewards: ['Coffee'],
            valid_until: null,
            expires_on: '2027-12-01T10:00:00Z',
          },
        ],
      },
    })
    renderApp('/account')

    const section = await screen.findByRole('region', { name: 'My stamp cards' })
    expect(within(section).getByRole('img', { name: '2 of 3 stamps' })).toBeInTheDocument()
    expect(section).toHaveTextContent('1 more for free: Coffee')
  })

  it("shows the stamps an order added on the order's page", async () => {
    server.use(
      http.get('*/api/v1/orders/:id/', () =>
        HttpResponse.json({ ...placedOrder, status: 'completed', stamps_earned: 3 }),
      ),
    )
    renderApp(`/order/${placedOrder.public_id}`)

    expect(await screen.findByText('+3 stamps on your card!')).toBeInTheDocument()
  })
})

describe('stamp cards for guests', () => {
  const coffeeCard = {
    name: 'Coffee card',
    stamps_required: 6,
    stamps_per_item: 1,
    earn_with: ['Coffee'],
    rewards: ['Coffee'],
  }

  function withStampCards(stamp_cards = [coffeeCard]) {
    server.use(
      http.get('*/api/v1/loyalty/program/', () =>
        HttpResponse.json({ program: null, stamp_cards }),
      ),
      http.get('*/api/v1/stores/', () => HttpResponse.json([store])),
    )
  }

  beforeEach(() => {
    useOrderSetup.setState({ fulfilment: 'pickup', storeSlug: null, address: null })
  })

  it('shows the empty cards and an invitation to sign up on the first page', async () => {
    fakeApi({ loggedIn: false })
    withStampCards()
    renderApp('/')

    const section = await screen.findByRole('region', { name: 'Stamp cards' })
    expect(within(section).getByRole('img', { name: '0 of 6 stamps' })).toBeInTheDocument()
    expect(section).toHaveTextContent('6 more for free: Coffee')
    expect(
      within(section).getByRole('link', { name: 'Sign up to start collecting' }),
    ).toHaveAttribute('href', '/account/signup?next=%2F')
    expect(within(section).getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/account/login?next=%2F',
    )
  })

  it('shows nothing to logged-in customers', async () => {
    fakeApi({ loggedIn: true })
    withStampCards()
    renderApp('/')

    expect(await screen.findByText('How would you like to order?')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Stamp cards' })).not.toBeInTheDocument()
  })

  it('shows nothing when no stamp card is running', async () => {
    fakeApi({ loggedIn: false })
    let asked = false
    server.use(
      http.get('*/api/v1/loyalty/program/', () => {
        asked = true
        return HttpResponse.json({ program: null, stamp_cards: [] })
      }),
      http.get('*/api/v1/stores/', () => HttpResponse.json([store])),
    )
    renderApp('/')

    expect(await screen.findByText('How would you like to order?')).toBeInTheDocument()
    await waitFor(() => expect(asked).toBe(true))
    expect(screen.queryByRole('region', { name: 'Stamp cards' })).not.toBeInTheDocument()
  })

  it("invites a guest to sign up on the order's page", async () => {
    fakeApi({ loggedIn: false })
    withStampCards()
    renderApp(`/order/${placedOrder.public_id}`)

    expect(
      await screen.findByText(
        'Sign up with the same email and collect stamps from your next order.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create account' })).toHaveAttribute(
      'href',
      `/account/signup?next=${encodeURIComponent(`/order/${placedOrder.public_id}`)}`,
    )
  })

  it("doesn't invite anyone to sign up on a member's order", async () => {
    fakeApi({ loggedIn: false })
    withStampCards()
    server.use(
      http.get('*/api/v1/orders/:id/', () =>
        HttpResponse.json({ ...placedOrder, status: 'completed', stamps_earned: 1 }),
      ),
    )
    renderApp(`/order/${placedOrder.public_id}`)

    expect(await screen.findByText('+1 stamp on your card!')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Create account' })).not.toBeInTheDocument()
  })

  it("doesn't invite logged-in customers on the order's page", async () => {
    fakeApi({ loggedIn: true })
    withStampCards()
    renderApp(`/order/${placedOrder.public_id}`)

    expect(await screen.findByText(`Order #${placedOrder.number}`)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Create account' })).toBeNull())
  })
})
