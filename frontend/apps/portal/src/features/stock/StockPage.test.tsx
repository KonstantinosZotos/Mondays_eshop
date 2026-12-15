import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { stock, store } from '../../test/fixtures'
import { loggedInAs, renderPortal } from '../../test/render'
import { server } from '../../test/setup'

describe('stock and pause', () => {
  beforeEach(() => loggedInAs([store]))

  function fakeApi() {
    const calls: { url: string; body: unknown }[] = []
    const record = async ({ request }: { request: Request }) => {
      calls.push({
        url: new URL(request.url).pathname,
        body: await request.json().catch(() => null),
      })
      return new HttpResponse(null, { status: 204 })
    }
    server.use(
      http.get('*/api/v1/portal/stores/:slug/board/', () =>
        HttpResponse.json({ server_time: '2026-12-07T10:00:00Z', store, orders: [] }),
      ),
      http.get('*/api/v1/portal/stores/:slug/stock/', () => HttpResponse.json(stock)),
      http.post('*/api/v1/portal/stores/:slug/stock/products/:id/', record),
      http.post('*/api/v1/portal/stores/:slug/stock/modifiers/:id/', record),
      http.post('*/api/v1/portal/stores/:slug/pause/', async ({ request }) => {
        calls.push({ url: '/pause', body: await request.json() })
        return HttpResponse.json({
          ...store,
          status: 'paused',
          paused_until: '2026-12-07T10:30:00Z',
        })
      }),
    )
    return calls
  }

  it('shows when out-of-stock items come back', async () => {
    fakeApi()
    renderPortal('/stores/kallithea/stock')

    expect(await screen.findByRole('switch', { name: 'Cappuccino' })).toHaveTextContent(
      'Εξαντλημένο έως 21:00',
    )
    expect(screen.getByRole('switch', { name: 'Flat white' })).toHaveTextContent(
      'Εξαντλημένο μέχρι επανενεργοποίηση',
    )
  })

  it('asks how long before marking a product out of stock', async () => {
    const user = userEvent.setup()
    const calls = fakeApi()
    renderPortal('/stores/kallithea/stock')

    await user.click(await screen.findByRole('switch', { name: 'Φρέντο Εσπρέσο' }))
    const choice = screen.getByRole('group', { name: 'Πόσο θα είναι εξαντλημένο: Φρέντο Εσπρέσο' })
    expect(calls).toEqual([]) // nothing changes until a choice is made
    await user.click(within(choice).getByRole('button', { name: 'Μέχρι το κλείσιμο (23:00)' }))

    await waitFor(() =>
      expect(calls).toEqual([
        {
          url: '/api/v1/portal/stores/kallithea/stock/products/1/',
          body: { available: false, until: 'closing' },
        },
      ]),
    )
    expect(
      screen.queryByRole('group', { name: /Πόσο θα είναι εξαντλημένο/ }),
    ).not.toBeInTheDocument()
  })

  it('marks an option out of stock until it is turned back on', async () => {
    const user = userEvent.setup()
    const calls = fakeApi()
    renderPortal('/stores/kallithea/stock')

    await user.click(await screen.findByRole('switch', { name: 'Γάλα βρώμης' }))
    await user.click(screen.getByRole('button', { name: 'Μέχρι να το ενεργοποιήσω ξανά' }))

    await waitFor(() =>
      expect(calls).toEqual([
        {
          url: '/api/v1/portal/stores/kallithea/stock/modifiers/9/',
          body: { available: false, until: 'reactivated' },
        },
      ]),
    )
  })

  it('cancels the choice without changing anything', async () => {
    const user = userEvent.setup()
    const calls = fakeApi()
    renderPortal('/stores/kallithea/stock')

    await user.click(await screen.findByRole('switch', { name: 'Φρέντο Εσπρέσο' }))
    await user.click(screen.getByRole('button', { name: 'Άκυρο' }))

    expect(
      screen.queryByRole('group', { name: /Πόσο θα είναι εξαντλημένο/ }),
    ).not.toBeInTheDocument()
    expect(calls).toEqual([])
  })

  it('makes an out-of-stock product available at once', async () => {
    const user = userEvent.setup()
    const calls = fakeApi()
    renderPortal('/stores/kallithea/stock')

    await user.click(await screen.findByRole('switch', { name: 'Flat white' }))

    await waitFor(() =>
      expect(calls).toEqual([
        { url: '/api/v1/portal/stores/kallithea/stock/products/3/', body: { available: true } },
      ]),
    )
  })

  it('finds products and options with the search box', async () => {
    const user = userEvent.setup()
    fakeApi()
    renderPortal('/stores/kallithea/stock')

    const search = await screen.findByRole('searchbox', { name: 'Αναζήτηση προϊόντος ή επιλογής' })
    await user.type(search, 'φρεντο') // no accents, lower case
    expect(screen.getByRole('switch', { name: 'Φρέντο Εσπρέσο' })).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Cappuccino' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Επιλογές' })).not.toBeInTheDocument()

    await user.clear(search)
    await user.type(search, 'milk') // the group's name shows its options
    expect(screen.getByRole('switch', { name: 'Γάλα βρώμης' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Προϊόντα' })).not.toBeInTheDocument()

    await user.type(search, ' zzz')
    expect(screen.getByText('Δεν βρέθηκε τίποτα για «milk zzz».')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Καθαρισμός αναζήτησης' }))
    expect(screen.getByRole('switch', { name: 'Cappuccino' })).toBeInTheDocument()
  })

  it('pauses online orders for 30 minutes', async () => {
    const user = userEvent.setup()
    const calls = fakeApi()
    renderPortal('/stores/kallithea')

    await user.click(await screen.findByRole('button', { name: /Παύση online παραγγελιών/ }))
    await user.click(screen.getByRole('button', { name: '30 λεπτά' }))

    await waitFor(() => expect(calls).toEqual([{ url: '/pause', body: { minutes: 30 } }]))
  })
})
