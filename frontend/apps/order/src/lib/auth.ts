/** The ordering app's login functions (shared code in @mondays/web), in the app's language. */
import { createBrowserAuth } from '@mondays/web'

import { currentLanguage } from '../i18n'

export {
  type AuthOutcome,
  type AuthUser,
  type FieldError,
  getCsrfToken,
  type SignupData,
} from '@mondays/web'

export const {
  getSession,
  login,
  signup,
  verifyEmail,
  resendVerificationCode,
  requestPasswordReset,
  resetPassword,
  logout,
} = createBrowserAuth({ getLanguage: currentLanguage })
