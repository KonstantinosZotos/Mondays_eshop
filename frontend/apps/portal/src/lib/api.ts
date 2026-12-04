import { createApiClient } from '@mondays/api'
import { createBrowserAuth, getCsrfToken } from '@mondays/web'

// The portal is in Greek, so the API answers in Greek (names, error messages).
const greek = () => 'el'

export const api = createApiClient({
  baseUrl: window.location.origin,
  getLanguage: greek,
  getCsrfToken,
})

export const auth = createBrowserAuth({ getLanguage: greek })
