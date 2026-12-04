/**
 * Login, signup, email verification and password reset, through django-allauth's
 * "browser" API: logging in sets a session cookie, and every request that
 * changes something carries the CSRF token (see getCsrfToken).
 *
 * allauth answers in several shapes (200 logged in, 401 with "pending" steps
 * such as verify_email, 400 with field errors). `outcome()` turns them into a
 * few clear cases the screens can act on. Shared by the ordering app and the
 * store portal; each passes its own language.
 */
import { type authComponents, createAuthClient } from '@mondays/api'

/** Django puts the CSRF token in a cookie; we send it back in a header. */
export function getCsrfToken(): string | undefined {
  return document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith('csrftoken='))
    ?.split('=')[1]
}

const BROWSER = { path: { client: 'browser' as const } }

export type AuthUser = authComponents['schemas']['User']

export interface FieldError {
  message: string
  param?: string // the field it's about (email, password, key...); empty = whole form
}

export type AuthOutcome =
  | { type: 'authenticated'; user: AuthUser }
  /** A step is still needed, e.g. "verify_email" or "password_reset_by_code". */
  | { type: 'pending'; flow: string }
  | { type: 'anonymous' }
  | { type: 'invalid'; errors: FieldError[] }

interface AllauthBody {
  status?: number
  data?: { user?: AuthUser; flows?: { id: string; is_pending?: boolean }[] }
  errors?: FieldError[]
}

function outcome(result: { data?: unknown; error?: unknown; response: Response }): AuthOutcome {
  const body = (result.data ?? result.error ?? {}) as AllauthBody
  const status = result.response.status
  if (status === 200 && body.data?.user) return { type: 'authenticated', user: body.data.user }
  if (status === 400) return { type: 'invalid', errors: body.errors ?? [] }
  const pending = body.data?.flows?.find((flow) => flow.is_pending)
  if (pending) return { type: 'pending', flow: pending.id }
  if (status === 401 || status === 410) return { type: 'anonymous' }
  // 409 (e.g. already logged in) and other unexpected answers.
  throw new Error(`Unexpected login API response: ${status}`)
}

export type SignupData = authComponents['schemas']['BaseSignup'] & { password: string }

export function createBrowserAuth({ getLanguage }: { getLanguage: () => string }) {
  const auth = createAuthClient({
    baseUrl: window.location.origin,
    getLanguage,
    getCsrfToken,
  })

  async function getSession(): Promise<AuthOutcome> {
    return outcome(await auth.GET('/_allauth/{client}/v1/auth/session', { params: BROWSER }))
  }

  async function login(email: string, password: string): Promise<AuthOutcome> {
    return outcome(
      await auth.POST('/_allauth/{client}/v1/auth/login', {
        params: BROWSER,
        body: { email, password },
      }),
    )
  }

  async function signup(data: SignupData): Promise<AuthOutcome> {
    return outcome(
      await auth.POST('/_allauth/{client}/v1/auth/signup', { params: BROWSER, body: data }),
    )
  }

  async function verifyEmail(code: string): Promise<AuthOutcome> {
    return outcome(
      await auth.POST('/_allauth/{client}/v1/auth/email/verify', {
        params: BROWSER,
        body: { key: code },
      }),
    )
  }

  async function resendVerificationCode(): Promise<void> {
    await auth.POST('/_allauth/{client}/v1/auth/email/verify/resend', { params: BROWSER })
  }

  async function requestPasswordReset(email: string): Promise<AuthOutcome> {
    return outcome(
      await auth.POST('/_allauth/{client}/v1/auth/password/request', {
        params: BROWSER,
        body: { email },
      }),
    )
  }

  async function resetPassword(code: string, password: string): Promise<AuthOutcome> {
    return outcome(
      await auth.POST('/_allauth/{client}/v1/auth/password/reset', {
        params: BROWSER,
        body: { key: code, password },
      }),
    )
  }

  async function logout(): Promise<void> {
    await auth.DELETE('/_allauth/{client}/v1/auth/session', { params: BROWSER })
  }

  return {
    getSession,
    login,
    signup,
    verifyEmail,
    resendVerificationCode,
    requestPasswordReset,
    resetPassword,
    logout,
  }
}
