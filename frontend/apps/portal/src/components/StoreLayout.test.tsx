import type { PortalOrder, PortalStore } from '@mondays/api'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { acceptedOrder, store } from '../test/fixtures'
import { loggedInAs, renderPortal } from '../test/render'
import { server } from '../test/setup'

/** A board whose store changes as the fulfilment endpoint is called. */
function fakeStore() {
  let current: PortalStore = { ...store }
  const sent: unknown[] = []
  server.use(
    http.get('*/api/v1/portal/stores/:slug/board/', () =>
      HttpResponse.json({ server_time: '2026-12-07T10:00:00Z', store: current, orders: [] }),
    ),
    http.post('*/api/v1/portal/stores/:slug/fulfilment/', async ({ request }) => {
      const body = (await request.json()) as { pickup?: boolean; delivery?: boolean }
      sent.push(body)
      current = {
        ...current,
        offers_pickup: body.pickup ?? current.offers_pickup,
        offers_delivery: body.delivery ?? current.offers_delivery,
      }
      return HttpResponse.json(current)
    }),
  )
  return sent
}

describe('closing delivery or pickup', () => {
  beforeEach(() => loggedInAs([store]))

  it('asks before closing, then shows it closed until reopened', async () => {
    const user = userEvent.setup()
    const sent = fakeStore()
    renderPortal('/stores/kallithea')

    await user.click(await screen.findByRole('button', { name: 'Παράδοση: ανοιχτή' }))
    // A stray tap changes nothing: it asks first, and "Πίσω" backs out.
    expect(sent).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Πίσω' }))
    await user.click(screen.getByRole('button', { name: 'Παράδοση: ανοιχτή' }))
    await user.click(screen.getByRole('button', { name: 'Ναι, κλείσιμο' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Παράδοση κλειστή')
    expect(screen.getByRole('button', { name: 'Παραλαβή: ανοιχτή' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Άνοιγμα' }))
    await waitFor(() => expect(sent).toEqual([{ delivery: false }, { delivery: true }]))
    expect(await screen.findByRole('button', { name: 'Παράδοση: ανοιχτή' })).toBeInTheDocument()
  })
})

describe('automatic acceptance', () => {
  beforeEach(() => loggedInAs([store]))
  afterEach(() => vi.restoreAllMocks())

  it('asks before switching on, shows the default times, and switches off', async () => {
    const user = userEvent.setup()
    let current: PortalStore = { ...store }
    const sent: unknown[] = []
    server.use(
      http.get('*/api/v1/portal/stores/:slug/board/', () =>
        HttpResponse.json({ server_time: '2026-12-07T10:00:00Z', store: current, orders: [] }),
      ),
      http.post('*/api/v1/portal/stores/:slug/auto-accept/', async ({ request }) => {
        const body = (await request.json()) as { enabled: boolean }
        sent.push(body)
        current = { ...current, auto_accept: body.enabled }
        return HttpResponse.json(current)
      }),
    )
    renderPortal('/stores/kallithea')

    await user.click(await screen.findByRole('button', { name: 'Αυτόματη αποδοχή: όχι' }))
    expect(sent).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Ναι, αυτόματα' }))

    expect(
      await screen.findByText(/Αυτόματη αποδοχή \(παραλαβή 15′ · παράδοση 35′\)/),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Διακοπή' }))
    await waitFor(() => expect(sent).toEqual([{ enabled: true }, { enabled: false }]))
  })

  it('prints an order that arrives already accepted, but not the ones there before', async () => {
    vi.spyOn(window, 'print').mockImplementation(() => {})
    const before = { ...acceptedOrder, auto_accepted: true }
    let orders: PortalOrder[] = [before]
    server.use(
      http.get('*/api/v1/portal/stores/:slug/board/', () =>
        HttpResponse.json({ server_time: '2026-12-07T10:00:00Z', store, orders }),
      ),
    )
    const { queryClient } = renderPortal('/stores/kallithea')
    await screen.findByRole('article', { name: '#100245' })
    expect(window.print).not.toHaveBeenCalled()

    orders = [
      { ...before, public_id: '11111111-0000-4000-8000-000000000009', number: '100250' },
      before,
    ]
    await queryClient.invalidateQueries({ queryKey: ['board', 'kallithea'] })

    expect(await screen.findByRole('article', { name: '#100250' })).toHaveTextContent(
      'Αυτόματη αποδοχή',
    )
    await waitFor(() => expect(window.print).toHaveBeenCalledTimes(1))
  })
})

describe('header menu', () => {
  beforeEach(() => {
    loggedInAs([store])
    server.use(
      http.get('*/api/v1/portal/stores/:slug/board/', () =>
        HttpResponse.json({ server_time: '2026-12-07T10:00:00Z', store, orders: [] }),
      ),
    )
  })

  it('keeps logout in the ☰ menu at the top right', async () => {
    const user = userEvent.setup()
    renderPortal('/stores/kallithea')

    const menu = await screen.findByRole('button', { name: 'Μενού' })
    expect(screen.queryByRole('menuitem', { name: 'Αποσύνδεση' })).not.toBeInTheDocument()

    await user.click(menu)
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('menuitem', { name: 'Αποσύνδεση' })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('offers the Windows app in a browser, but not inside the app', async () => {
    const user = userEvent.setup()
    renderPortal('/stores/kallithea')

    await user.click(await screen.findByRole('button', { name: 'Μενού' }))
    expect(screen.getByRole('menuitem', { name: /Λήψη εφαρμογής για Windows/ })).toHaveAttribute(
      'href',
      '/downloads/MondaysStore-Setup.exe',
    )
    cleanup() // start again, this time inside the app

    window.mondaysDesktop = { print: async () => true }
    try {
      renderPortal('/stores/kallithea')
      await user.click(await screen.findByRole('button', { name: 'Μενού' }))
      expect(screen.getByRole('menuitem', { name: 'Αποσύνδεση' })).toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: /Λήψη εφαρμογής/ })).not.toBeInTheDocument()
    } finally {
      delete window.mondaysDesktop
    }
  })
})
