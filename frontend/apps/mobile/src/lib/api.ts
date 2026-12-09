import { createApiClient } from '@mondays/api'
import { createAppAuth } from '@mondays/web'

import { currentLanguage } from '../i18n'
import { API_URL } from './config'
import { sessionToken } from './session'

/** Our API (/api/v1/...), typed from the backend's schema. */
export const api = createApiClient({
  baseUrl: API_URL,
  getLanguage: currentLanguage,
  getSessionToken: sessionToken.get,
})

/** Login, signup, email codes and password reset (django-allauth, "app" flavour). */
export const auth = createAppAuth({
  baseUrl: API_URL,
  getLanguage: currentLanguage,
  getSessionToken: sessionToken.get,
  onSessionToken: sessionToken.set,
})
