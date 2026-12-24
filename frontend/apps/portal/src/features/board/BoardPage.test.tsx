import type { PortalOrder } from '@mondays/api'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { acceptedOrder, pendingOrder, store } from '../../test/fixtures'
import { loggedInAs, renderPortal } from '../../test/render'
import { server } from '../../test/setup'

/** The board answers with `orders`; actions are recorded. */
function fakeBoard(orders: PortalOrder[], serverTime = '2026-12-07T10:02:30Z') {
  const actions: { action: string; body: unknown }[] = []
  server.use(
    http.get('*/api/v1/portal/stores/:slug/board/', () =>
      HttpResponse.json({ server_time: serverTime, store, orders }),
    ),
    http.post('*/api/v1/portal/orders/:id/actions/:action/', async ({ params, request }) => {
      actions.push({ action: String(params.action), body: await request.json().catch(() => null) })
      return HttpResponse.json(params.action === 'accept' ? acceptedOrder : pendingOrder)
    }),
  )
  return actions
}

describe('orders board', () => {
  beforeEach(() => {
    loggedInAs([store])
    vi.spyOn(window, 'print').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('shows new orders with everything the store needs and the auto-cancel countdown', async () => {
    fakeBoard([pendingOrder])
    renderPortal('/stores/kallithea')

    const column = await screen.findByRole('region', { name: 'Νέες' })
    const card = within(column).getByRole('article', { name: '#100245' })
    expect(card).toHaveTextContent('Φρέντο Εσπρέσο')
    expect(card).toHaveTextContent('Γάλα βρώμης, Σιρόπι (Καραμέλα)')
    expect(card).toHaveTextContent('Σημειώσεις: Διπλό καλαμάκι') // the product's note
    expect(card).toHaveTextContent('Χωρίς πάγο')
    expect(card).toHaveTextContent('Όροφος 2 · Παπαδοπούλου')
    // accept_by 10:10, server time 10:02:30 -> 7:30 left, whatever the device's clock says
    // (7:29 if a second passes before the check)
    expect(card).toHaveTextContent(/Αυτόματη ακύρωση σε 7:(30|29)/)
    expect(screen.getByRole('link', { name: /Παραγγελίες/ })).toHaveTextContent('1') // pending badge
    expect(document.querySelector('.alarm-flash')).toBeInTheDocument() // flashing screen edge
  })

  it('accepts with one tap on the minutes and prints the ticket', async () => {
    const user = userEvent.setup()
    const actions = fakeBoard([pendingOrder])
    renderPortal('/stores/kallithea')

    const card = await screen.findByRole('article', { name: '#100245' })
    expect(within(card).getByRole('button', { name: '35′' })).toBeInTheDocument() // the store's default
    await user.click(within(card).getByRole('button', { name: '20′' }))

    await waitFor(() => expect(actions).toEqual([{ action: 'accept', body: { minutes: 20 } }]))
    await waitFor(() => expect(window.print).toHaveBeenCalled())
    const ticket = document.getElementById('print-root')!
    expect(ticket).toHaveTextContent('#100245')
    expect(ticket).toHaveTextContent('Παράδοση στις 12:37') // promised time, labelled
    expect(ticket).toHaveTextContent('Παραγγελία 12:00') // when it was placed
    expect(ticket).toHaveTextContent('– Σιρόπι (Καραμέλα)')
    expect(ticket).toHaveTextContent('Σημειώσεις: Διπλό καλαμάκι')
    expect(ticket).toHaveTextContent('Σημειώσεις: Χωρίς πάγο')
  })

  it('prints through the Windows app when the portal runs inside it', async () => {
    const user = userEvent.setup()
    const print = vi.fn(async () => true)
    window.mondaysDesktop = { print }
    try {
      fakeBoard([pendingOrder])
      renderPortal('/stores/kallithea')

      const card = await screen.findByRole('article', { name: '#100245' })
      await user.click(within(card).getByRole('button', { name: '20′' }))

      await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
      expect(window.print).not.toHaveBeenCalled() // no browser print window
    } finally {
      delete window.mondaysDesktop
    }
  })

  it('rejects with a quick reason', async () => {
    const user = userEvent.setup()
    const actions = fakeBoard([pendingOrder])
    renderPortal('/stores/kallithea')

    const card = await screen.findByRole('article', { name: '#100245' })
    await user.click(within(card).getByRole('button', { name: 'Απόρριψη' }))
    await user.click(within(card).getByRole('button', { name: 'Πολύς φόρτος' }))
    await user.click(within(card).getByRole('button', { name: 'Απόρριψη παραγγελίας' }))

    await waitFor(() =>
      expect(actions).toEqual([{ action: 'reject', body: { reason: 'Πολύς φόρτος' } }]),
    )
  })

  it("lists today's finished orders with the date and time they were placed", async () => {
    const user = userEvent.setup()
    fakeBoard([{ ...pendingOrder, status: 'completed' }])
    renderPortal('/stores/kallithea')

    await user.click(await screen.findByText(/Ολοκληρωμένες σήμερα \(1\)/))
    const row = screen.getByRole('listitem')
    expect(row).toHaveTextContent('#100245')
    expect(row).toHaveTextContent('Ολοκληρώθηκε')
    expect(row).toHaveTextContent('7 Δεκ 2026, 12:00') // Athens time
  })

  it('shows accepted orders with their time and next step', async () => {
    fakeBoard([acceptedOrder])
    renderPortal('/stores/kallithea')

    const column = await screen.findByRole('region', { name: 'Σε προετοιμασία' })
    const card = within(column).getByRole('article', { name: '#100245' })
    expect(card).toHaveTextContent('Παράδοση στις 12:37')
    expect(within(card).getByRole('button', { name: 'Στον δρόμο' })).toBeInTheDocument()
    expect(document.querySelector('.alarm-flash')).not.toBeInTheDocument() // nothing waiting
  })

  it('does not auto-print when the device setting is off', async () => {
    const user = userEvent.setup()
    localStorage.setItem('portal.autoPrint', 'false')
    fakeBoard([pendingOrder])
    renderPortal('/stores/kallithea')

    await user.click(
      within(await screen.findByRole('article', { name: '#100245' })).getByRole('button', {
        name: '15′',
      }),
    )

    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'Αυτόματη εκτύπωση' })).not.toBeChecked(),
    )
    expect(window.print).not.toHaveBeenCalled()
  })

  it('shows whether the order reached the POS and lets staff send it again', async () => {
    const user = userEvent.setup()
    const failed: PortalOrder = {
      ...acceptedOrder,
      actions: [...acceptedOrder.actions, 'pos_retry'],
      pos: { status: 'failed', error: 'HTTP 502', xqpos_number: '', can_retry: true },
    }
    const sent: PortalOrder = {
      ...acceptedOrder,
      public_id: '11111111-0000-4000-8000-000000000002',
      number: '100246',
      pos: { status: 'sent', error: '', xqpos_number: '17', can_retry: false },
    }
    const manual: PortalOrder = {
      ...acceptedOrder,
      public_id: '11111111-0000-4000-8000-000000000003',
      number: '100247',
      pos: { status: 'manual', error: 'Cappuccino', xqpos_number: '', can_retry: false },
    }
    const actions = fakeBoard([failed, sent, manual])
    renderPortal('/stores/kallithea')

    const failedCard = await screen.findByRole('article', { name: '#100245' })
    expect(failedCard).toHaveTextContent('Δεν στάλθηκε στο POS')
    expect(screen.getByRole('article', { name: '#100246' })).toHaveTextContent(
      '✓ Στάλθηκε στο POS · #17 στο POS',
    )
    expect(screen.getByRole('article', { name: '#100247' })).toHaveTextContent(
      'Δεν στέλνονται ακόμη αυτόματα: Cappuccino',
    )
    await user.click(within(failedCard).getByRole('button', { name: 'Αποστολή ξανά' }))
    await waitFor(() => expect(actions.map((a) => a.action)).toEqual(['pos_retry']))
  })
})
