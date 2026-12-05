import type { GalleryPhoto, LoyaltyInfo, Store } from '@mondays/api'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRoutesStub } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { LegalText } from '../components/LegalText'
import { allPaths } from '../lib/paths'
import GalleryPage from './gallery'
import RewardsPage from './rewards'
import StorePage from './store'

vi.mock('../effects/motion', () => ({ scrollScene: () => () => {}, getLenis: () => null }))

beforeAll(() => {
  // jsdom has no <dialog> methods
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
})
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(null, { status: 503 }))),
  )
})
afterEach(() => vi.unstubAllGlobals())

type RouteComponent = Parameters<typeof createRoutesStub>[0][number]['Component']

function renderPage(path: string, pattern: string, Component: RouteComponent, loaderData: unknown) {
  const Stub = createRoutesStub([
    { path: pattern, Component, loader: () => loaderData, HydrateFallback: () => null },
  ])
  render(<Stub initialEntries={[path]} />)
}

const store = (slug: string, name: string): Store =>
  ({
    slug,
    name,
    address: 'Σιβιτανίδου 16, Καλλιθέα 176 76',
    phone: '+302109519775',
    latitude: 37.95,
    longitude: 23.7,
    offers_pickup: true,
    offers_delivery: false,
    status: 'open',
    next_opening_at: null,
    opening_hours: [
      { weekday: 0, opens_at: '07:00:00', closes_at: '21:00:00' },
      { weekday: 5, opens_at: '08:00:00', closes_at: '14:00:00' },
      { weekday: 5, opens_at: '17:00:00', closes_at: '22:00:00' },
    ],
  }) as unknown as Store

describe('pages', () => {
  it('pre-renders a page per store, in both languages', () => {
    const paths = allPaths(['mondays-kallithea'])
    expect(paths).toEqual(
      expect.arrayContaining(['/stores/mondays-kallithea', '/en/stores/mondays-kallithea']),
    )
    expect(paths).not.toContain('/stores/:slug')
    expect(paths).toEqual(expect.arrayContaining(['/legal/privacy', '/en/gallery']))
  })

  it('shows the legal texts with headings, lists and links', () => {
    const markdown =
      '## Ορισμοί\n\nΠρώτη παράγραφος.\n\n- ένα\n\n- δύο\n\nΔείτε την [Πολιτική Cookies](/legal/cookies) και το [www.dpa.gr](https://www.dpa.gr).'
    const Stub = createRoutesStub([
      { path: '/', Component: () => <LegalText markdown={markdown} /> },
    ])
    render(<Stub initialEntries={['/']} />)
    expect(screen.getByRole('heading', { name: 'Ορισμοί' })).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['ένα', 'δύο'])
    expect(screen.getByRole('link', { name: 'Πολιτική Cookies' })).toHaveAttribute(
      'href',
      '/legal/cookies',
    )
    const external = screen.getByRole('link', { name: 'www.dpa.gr' })
    expect(external).toHaveAttribute('target', '_blank') // other websites open in a new tab
  })

  it("shows a store's week, its other stores and its data for search engines", async () => {
    const stores = [
      store('mondays-kallithea', "Monday's Καλλιθέα"),
      store('mondays-tavros', "Monday's Ταύρος"),
    ]
    renderPage('/stores/mondays-kallithea', '/stores/:slug', StorePage, {
      lang: 'el',
      slug: 'mondays-kallithea',
      stores,
    })

    expect(await screen.findByRole('heading', { level: 1, name: 'ΚΑΛΛΙΘΕΑ' })).toBeInTheDocument()
    const week = screen.getByRole('table')
    expect(within(week).getByRole('row', { name: /Δευτέρα/ })).toHaveTextContent('07:00 – 21:00')
    expect(within(week).getByRole('row', { name: /Σάββατο/ })).toHaveTextContent(
      '08:00 – 14:00, 17:00 – 22:00',
    )
    expect(within(week).getByRole('row', { name: /Κυριακή/ })).toHaveTextContent('Κλειστά')
    expect(screen.getByText(/Online παραγγελία: Παραλαβή$/)).toBeInTheDocument() // no delivery here
    expect(screen.getByRole('link', { name: 'ΤΑΥΡΟΣ →' })).toHaveAttribute(
      'href',
      '/stores/mondays-tavros',
    )

    const data = JSON.parse(
      document.querySelector('script[type="application/ld+json"]')!.textContent!,
    )
    expect(data).toMatchObject({
      '@type': 'CafeOrCoffeeShop',
      name: "Monday's Καλλιθέα",
      telephone: '+302109519775',
    })
    expect(data.openingHoursSpecification).toHaveLength(3)
  })

  it('opens gallery photos large and moves between them', async () => {
    const user = userEvent.setup()
    const photo = (id: number, alt: string): GalleryPhoto => ({
      id,
      alt,
      image: `/full-${id}.jpg`,
      thumbnail: `/small-${id}.jpg`,
      video: null,
      width: 1600,
      height: 2000,
    })
    renderPage('/gallery', '/gallery', GalleryPage, {
      lang: 'el',
      photos: [photo(1, 'Barista'), photo(2, 'Espresso'), photo(3, 'Χυμός')],
    })

    await user.click(await screen.findByRole('button', { name: 'Άνοιγμα φωτογραφίας: Espresso' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('img', { name: 'Espresso' })).toHaveAttribute(
      'src',
      '/full-2.jpg',
    )
    expect(dialog).toHaveTextContent('2 / 3')

    await user.click(within(dialog).getByRole('button', { name: 'Επόμενη' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Χυμός')
    await user.keyboard('{ArrowRight}') // back to the first, round the end
    expect(screen.getByRole('dialog')).toHaveTextContent('Barista')

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Κλείσιμο' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('plays a gallery video with its photo as the cover', async () => {
    const user = userEvent.setup()
    renderPage('/en/gallery', '/en/gallery', GalleryPage, {
      lang: 'en',
      photos: [
        {
          id: 7,
          alt: 'Festival night',
          image: '/cover-7.jpg',
          thumbnail: '/small-7.jpg',
          video: '/festival.mp4',
          width: 1080,
          height: 1920,
        },
      ],
    })

    await user.click(await screen.findByRole('button', { name: 'Play video: Festival night' }))
    const video = screen.getByRole('dialog').querySelector('video')
    expect(video).toHaveAttribute('src', '/festival.mp4')
    expect(video).toHaveAttribute('poster', '/cover-7.jpg')
    expect(video).toHaveAttribute('playsinline') // on iPhone it plays in the page, not full screen
  })

  it('promises nothing on the rewards page when no scheme is running', async () => {
    const loyalty: LoyaltyInfo = { program: null, stamp_cards: [] }
    renderPage('/en/rewards', '/en/rewards', RewardsPage, { lang: 'en', loyalty })

    expect(
      await screen.findByText('No rewards scheme is running right now. Back soon!'),
    ).toBeInTheDocument()
    expect(screen.queryByText('HOW IT WORKS')).not.toBeInTheDocument()
  })
})
