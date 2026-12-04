import type { PortalStore } from '@mondays/api'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { store } from '../test/fixtures'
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
