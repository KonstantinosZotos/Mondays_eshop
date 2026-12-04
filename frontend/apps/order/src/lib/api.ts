import { createApiClient } from '@mondays/api'

import { currentLanguage } from '../i18n'
import { getCsrfToken } from './auth'

/**
 * The app's API client. It calls the API on the page's own address: in
 * development Vite forwards /api to Django; in production the web server does.
 */
export const api = createApiClient({
  baseUrl: window.location.origin,
  getLanguage: currentLanguage,
  getCsrfToken, // logged-in requests that change something need Django's CSRF token
})
