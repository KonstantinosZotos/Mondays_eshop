import './i18n'
import './index.css'

import { ApiError } from '@mondays/api'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'

import { router } from './app/router'
import { consent } from './lib/consent'

// The visitor's earlier cookie choice (made here or on mondayscafe.gr) starts Analytics, if accepted.
const saved = consent.readConsent()
if (saved) consent.applyConsent(saved)

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000, // data counts as fresh for 30 s: no refetch when revisiting a page
      // Retry once on network or server errors, but not on "not found" and other 4xx answers.
      retry: (failures, error) =>
        failures < 1 && !(error instanceof ApiError && error.status < 500),
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
