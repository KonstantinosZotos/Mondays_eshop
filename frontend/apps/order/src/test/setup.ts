// Runs before every test file.
import '@testing-library/jest-dom/vitest' // adds matchers such as toBeInTheDocument()
import '../i18n'

import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'

import { server } from './server'

// Fake API (MSW): requests made by the components are answered by handlers
// defined in each test, so tests run without Django.
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  server.resetHandlers()
  cleanup()
  localStorage.clear()
})
afterAll(() => server.close())
