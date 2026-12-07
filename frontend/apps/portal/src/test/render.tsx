import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router'

import { routes } from '../app/router'
import { PrintProvider } from '../features/printing/PrintProvider'
import { server } from './setup'

/** Logged in as staff of these stores. */
export function loggedInAs(stores: unknown[]) {
  server.use(
    http.get('*/_allauth/browser/v1/auth/session', () =>
      HttpResponse.json({
        status: 200,
        data: {
          user: { display: 'Ελένη', email: 'eleni@mondayscafe.gr', has_usable_password: true },
          methods: [],
        },
        meta: { is_authenticated: true },
      }),
    ),
    http.get('*/api/v1/portal/stores/', () => HttpResponse.json(stores)),
  )
}

export function renderPortal(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  // The ticket is printed into #print-root (as in index.html).
  if (!document.getElementById('print-root')) {
    const root = document.createElement('div')
    root.id = 'print-root'
    document.body.append(root)
  }
  render(
    <QueryClientProvider client={queryClient}>
      <PrintProvider>
        <RouterProvider router={router} />
      </PrintProvider>
    </QueryClientProvider>,
  )
  return { router, queryClient }
}
