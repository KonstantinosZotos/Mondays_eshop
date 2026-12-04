import './index.css'

import { ApiError } from '@mondays/api'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'

import { router } from './app/router'
import { PrintProvider } from './features/printing/PrintProvider'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failures, error) =>
        failures < 2 && !(error instanceof ApiError && error.status < 500),
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <PrintProvider>
        <RouterProvider router={router} />
      </PrintProvider>
    </QueryClientProvider>
  </StrictMode>,
)
