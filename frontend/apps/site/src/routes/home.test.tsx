import type { LoyaltyInfo, Store } from '@mondays/api'
import { render, screen, within } from '@testing-library/react'
import { createRoutesStub } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import HomePage from './home'

// The WebGL hero and the scroll animations need a real browser: left out here.
vi.mock('../effects/motion', () => ({ scrollScene: () => () => {}, getLenis: () => null }))
vi.mock('../effects/coffeeReveal', () => ({ startCoffeeReveal: () => null }))

const hours = Array.from({ length: 7 }, (_, weekday) => ({
  weekday,
  opens_at: '07:00:00',
  closes_at: '21:00:00',
}))
const store = (slug: string, name: string, status: Store['status']): Store =>
  ({
    slug,
    name,
    address: 'Σιβιτανίδου 16, Καλλιθέα 176 76',
    phone: '+302109519775',
    latitude: 37.95,
    longitude: 23.7,
    status,
    next_opening_at: status === 'closed' ? '2026-12-08T07:00:00+02:00' : null,
    opening_hours: hours,
  }) as unknown as Store

const loyalty: LoyaltyInfo = {
  program: {
    points_per_euro: '0.00',
    points_per_order: 0,
    welcome_bonus_points: 0,
    reward_points: 70,
    reward_value: '2.00',
    redeem_in_steps: true,
    min_points_to_redeem: 70,
    max_redeem_percent: 100,
    expire_after_inactive_months: 12,
    item_rules: [{ name: 'Κάθε καφές', points_per_item: 10 }],
  },
  stamp_cards: [
    {
      name: "Κάρτα Monday's",
      stamps_required: 6,
      stamps_per_item: 1,
      earn_with: ['Καφέδες'],
      rewards: ['Καφέδες'],
    },
  ],
}

function data(lang: 'el' | 'en', overrides: Partial<{ loyalty: LoyaltyInfo }> = {}) {
  return {
    lang,
    stores: [
      store('mondays-kallithea', "Monday's Καλλιθέα", 'open'),
      store('mondays-tavros', "Monday's Ταύρος", 'closed'),
    ],
    popular: [
      {
        id: 37,
        name: 'Freddo espresso',
        description: '',
        image: '/f.jpg',
        price: '2.30',
        is_available: true,
        modifier_groups: [],
        category: 'Καφέδες',
      },
    ],
    loyalty,
    ...overrides,
  }
}

function renderHome(path: string, loaderData: ReturnType<typeof data>) {
  const Stub = createRoutesStub([
    { path, Component: HomePage, loader: () => loaderData, HydrateFallback: () => null },
  ])
  render(<Stub initialEntries={[path]} />)
}

describe('home page', () => {
  beforeEach(() => {
    // the live store refresh: answer with nothing new
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status: 503 }))),
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it('shows the order buttons, favourites, stamp card and stores in Greek', async () => {
    renderHome('/', data('el'))

    const pickup = await screen.findByRole('link', { name: 'ΠΑΡΑΛΑΒΗ ΑΠΟ ΚΑΤΑΣΤΗΜΑ →' })
    expect(pickup).toHaveAttribute('href', 'http://localhost:5173/?tab=pickup')
    expect(screen.getByRole('link', { name: 'DELIVERY ΣΤΗΝ ΠΟΡΤΑ ΣΟΥ →' })).toHaveAttribute(
      'href',
      'http://localhost:5173/?tab=delivery',
    )
    expect(screen.getByRole('heading', { name: 'Freddo espresso' })).toBeInTheDocument()

    // 6 stamps fill the card, so the 7th coffee is free
    const rewards = screen.getByRole('heading', { name: /Ο 7ος ΚΑΦΕΣ/ })
    expect(rewards).toHaveTextContent('ΔΩΡΕΑΝ')
    expect(screen.getByText(/70 πόντοι = 2,00 € έκπτωση/)).toBeInTheDocument()

    const kallithea = screen.getByRole('heading', { name: 'ΚΑΛΛΙΘΕΑ' }).closest('li')!
    expect(within(kallithea).getByText('ΑΝΟΙΧΤΟ ΤΩΡΑ')).toBeInTheDocument()
    expect(within(kallithea).getByRole('link', { name: 'ΠΑΡΑΓΓΕΙΛΕ' })).toHaveAttribute(
      'href',
      'http://localhost:5173/mondays-kallithea',
    )
    const tavros = screen.getByRole('heading', { name: 'ΤΑΥΡΟΣ' }).closest('li')!
    expect(within(tavros).getByText(/ΚΛΕΙΣΤΟ · ΑΝΟΙΓΕΙ/)).toBeInTheDocument()
    expect(screen.getByText('ΑΝΟΙΧΤΑ ΚΑΘΕ ΜΕΡΑ 07:00 – 21:00')).toBeInTheDocument()
  })

  it('speaks English under /en', async () => {
    renderHome('/en', data('en'))

    expect(await screen.findByRole('link', { name: 'PICK UP IN STORE →' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /YOUR 7TH COFFEE/ })).toHaveTextContent('IS ON US')
  })

  it('promises no rewards when no scheme is active', async () => {
    renderHome('/', data('el', { loyalty: { program: null, stamp_cards: [] } }))

    await screen.findByRole('link', { name: 'ΠΑΡΑΛΑΒΗ ΑΠΟ ΚΑΤΑΣΤΗΜΑ →' })
    expect(screen.queryByText("MONDAY'S REWARDS")).not.toBeInTheDocument()
  })
})
