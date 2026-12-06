import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

/** allauth's answer for a visitor who isn't logged in. */
export const anonymousSession = {
  status: 401,
  data: { flows: [{ id: 'login' }, { id: 'signup' }] },
  meta: { is_authenticated: false },
}

/**
 * Answers every test gets unless it says otherwise (server.use in a test
 * adds handlers on top, and they are reset after each test).
 */
const defaults = [
  http.get('*/_allauth/browser/v1/auth/session', () =>
    HttpResponse.json(anonymousSession, { status: 401 }),
  ),
  // No loyalty scheme running, unless a test says otherwise.
  http.get('*/api/v1/loyalty/program/', () =>
    HttpResponse.json({ program: null, stamp_cards: [] }),
  ),
  // No recent orders and no order history, unless a test says otherwise.
  http.get('*/api/v1/orders/recent/', () => HttpResponse.json([])),
  http.get('*/api/v1/orders/mine/', () =>
    HttpResponse.json({ count: 0, next: null, previous: null, results: [] }),
  ),
]

export const server = setupServer(...defaults)
