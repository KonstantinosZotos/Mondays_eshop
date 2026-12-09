/**
 * Login, signup, email verification and password reset, through django-allauth's
 * headless API, in its two flavours:
 * - "browser" (the websites): logging in sets a session cookie, and every
 *   request that changes something carries the CSRF token (see getCsrfToken).
 * - "app" (the mobile app): no cookies. allauth answers with a session token,
 *   which the app keeps and sends back in the "X-Session-Token" header.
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
  meta?: { session_token?: string }
}

/** The app keeps its login here: a new token, or null when it's no longer valid. */
type TokenListener = (token: string | null) => void

function outcome(
  result: { data?: unknown; error?: unknown; response: Response },
  onSessionToken?: TokenListener,
): AuthOutcome {
  const body = (result.data ?? result.error ?? {}) as AllauthBody
  const status = result.response.status
  // App flavour: allauth hands out the token at login, signup and verification,
  // and answers 410 Gone when the token we sent has expired or was logged out.
  if (body.meta?.session_token) onSessionToken?.(body.meta.session_token)
  else if (status === 410) onSessionToken?.(null)
  if (status === 200 && body.data?.user) return { type: 'authenticated', user: body.data.user }
  if (status === 400) return { type: 'invalid', errors: body.errors ?? [] }
  const pending = body.data?.flows?.find((flow) => flow.is_pending)
  if (pending) return { type: 'pending', flow: pending.id }
  if (status === 401 || status === 410) return { type: 'anonymous' }
  // 409 (e.g. already logged in) and other unexpected answers.
  throw new Error(`Unexpected login API response: ${status}`)
}

export type SignupData = authComponents['schemas']['BaseSignup'] & { password: string }

interface AuthOptions {
  client: 'browser' | 'app'
  baseUrl: string
  getLanguage: () => string
  getCsrfToken?: () => string | undefined
  getSessionToken?: () => string | null | undefined
  onSessionToken?: TokenListener
}

/** The websites: logged in with a cookie on the page's own address. */
export function createBrowserAuth({ getLanguage }: { getLanguage: () => string }) {
  return createAuth({
    client: 'browser',
    baseUrl: window.location.origin,
    getLanguage,
    getCsrfToken,
  })
}

/** The mobile app: logged in with a session token, kept by the app. */
export function createAppAuth(options: {
  baseUrl: string
  getLanguage: () => string
  getSessionToken: () => string | null | undefined
  onSessionToken: TokenListener
}) {
  return createAuth({ client: 'app', ...options })
}

function createAuth({ client, onSessionToken, ...clientOptions }: AuthOptions) {
  const auth = createAuthClient(clientOptions)
  const CLIENT = { path: { client } }
  const answer = (result: Parameters<typeof outcome>[0]) => outcome(result, onSessionToken)

  async function getSession(): Promise<AuthOutcome> {
    return answer(await auth.GET('/_allauth/{client}/v1/auth/session', { params: CLIENT }))
  }

  async function login(email: string, password: string): Promise<AuthOutcome> {
    return answer(
      await auth.POST('/_allauth/{client}/v1/auth/login', {
        params: CLIENT,
        body: { email, password },
      }),
    )
  }

  async function signup(data: SignupData): Promise<AuthOutcome> {
    return answer(
      await auth.POST('/_allauth/{client}/v1/auth/signup', { params: CLIENT, body: data }),
    )
  }

  async function verifyEmail(code: string): Promise<AuthOutcome> {
    return answer(
      await auth.POST('/_allauth/{client}/v1/auth/email/verify', {
        params: CLIENT,
        body: { key: code },
      }),
    )
  }

  async function resendVerificationCode(): Promise<void> {
    await auth.POST('/_allauth/{client}/v1/auth/email/verify/resend', { params: CLIENT })
  }

  async function requestPasswordReset(email: string): Promise<AuthOutcome> {
    return answer(
      await auth.POST('/_allauth/{client}/v1/auth/password/request', {
        params: CLIENT,
        body: { email },
      }),
    )
  }

  async function resetPassword(code: string, password: string): Promise<AuthOutcome> {
    return answer(
      await auth.POST('/_allauth/{client}/v1/auth/password/reset', {
        params: CLIENT,
        body: { key: code, password },
      }),
    )
  }

  async function logout(): Promise<void> {
    await auth.DELETE('/_allauth/{client}/v1/auth/session', { params: CLIENT })
    onSessionToken?.(null) // logged out, whatever the answer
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
