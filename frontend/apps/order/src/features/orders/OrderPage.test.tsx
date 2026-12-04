import type { Order } from '@mondays/api'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { placedOrder } from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'

const url = `/order/${placedOrder.public_id}`

describe('order page', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })

  it('shows the promised time and the timeline once the store accepts', async () => {
    const accepted: Order = {
      ...placedOrder,
      status: 'accepted',
      can_cancel: false,
      estimated_at: '2026-12-07T10:35:00Z', // 12:35 in Athens
      events: [
        ...placedOrder.events,
        {
          event_type: 'status_changed',
          to_status: 'accepted',
          estimated_at: '2026-12-07T10:35:00Z',
          created_at: '2026-12-07T10:02:00Z',
        },
      ],
    }
    server.use(http.get('*/api/v1/orders/:id/', () => HttpResponse.json(accepted)))
    renderApp(url)

    expect(await screen.findByText('Arrives around 12:35')).toBeInTheDocument()
    const timeline = screen.getByRole('region', { name: 'Order progress' })
    expect(timeline).toHaveTextContent('12:00Order placed')
    expect(timeline).toHaveTextContent('12:02The store accepted your order')
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument()
  })

  it('lets the customer cancel while the order is pending', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    server.use(
      http.get('*/api/v1/orders/:id/', () => HttpResponse.json(placedOrder)),
      http.post('*/api/v1/orders/:id/cancel/', () =>
        HttpResponse.json({ ...placedOrder, status: 'cancelled', can_cancel: false }),
      ),
    )
    renderApp(url)

    await user.click(await screen.findByRole('button', { name: 'Cancel order' }))

    expect(await screen.findByText('The order was cancelled.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument()
  })

  it('explains a rejection with the reason', async () => {
    server.use(
      http.get('*/api/v1/orders/:id/', () =>
        HttpResponse.json({
          ...placedOrder,
          status: 'rejected',
          can_cancel: false,
          rejection_reason: 'Out of milk',
        }),
      ),
    )
    renderApp(url)

    expect(
      await screen.findByText("Sorry, Monday's Syntagma can't take your order."),
    ).toBeInTheDocument()
    expect(screen.getByText('Reason: Out of milk')).toBeInTheDocument()
  })

  it('says when an order does not exist', async () => {
    server.use(
      http.get('*/api/v1/orders/:id/', () =>
        HttpResponse.json({ detail: 'Not found.' }, { status: 404 }),
      ),
    )
    renderApp(url)

    expect(await screen.findByText('Order not found.')).toBeInTheDocument()
  })
})
