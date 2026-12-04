import { screen, waitFor } from '@testing-library/react'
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

  it('marks a product out of stock and shows when items come back', async () => {
    const user = userEvent.setup()
    const calls = fakeApi()
    renderPortal('/stores/kallithea/stock')

    expect(await screen.findByRole('switch', { name: 'Cappuccino' })).toHaveTextContent(
      'Εξαντλημένο έως 21:00',
    )
    await user.click(screen.getByRole('switch', { name: 'Φρέντο Εσπρέσο' }))

    await waitFor(() =>
      expect(calls).toEqual([
        { url: '/api/v1/portal/stores/kallithea/stock/products/1/', body: { available: false } },
      ]),
    )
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
