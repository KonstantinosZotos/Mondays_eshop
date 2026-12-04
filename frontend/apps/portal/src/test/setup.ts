import '@testing-library/jest-dom/vitest'

import { cleanup } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll } from 'vitest'

export const server = setupServer(
  http.get('*/_allauth/browser/v1/auth/session', () =>
    HttpResponse.json(
      { status: 401, data: { flows: [] }, meta: { is_authenticated: false } },
      { status: 401 },
    ),
  ),
)

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  server.resetHandlers()
  cleanup()
  localStorage.clear()
})
afterAll(() => server.close())
