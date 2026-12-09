import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react-native'
import type { ReactElement } from 'react'

import { SessionProvider } from '../features/account/session'
import { StoreChoiceProvider } from '../features/stores/StoreChoice'

/** Renders a screen with what the app's frame gives it (data loading, the login). */
export async function renderScreen(screen: ReactElement) {
  // gcTime Infinity: no clean-up timers left running after a test.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <StoreChoiceProvider>{screen}</StoreChoiceProvider>
      </SessionProvider>
    </QueryClientProvider>,
  )
}
