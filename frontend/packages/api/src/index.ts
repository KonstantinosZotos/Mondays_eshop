/**
 * Typed client for the Mondays API.
 *
 * schema.ts is GENERATED from the backend's OpenAPI schema (openapi.yaml):
 *
 *   pnpm api:sync      (from frontend/: exports the schema from Django, then generates)
 *
 * auth-schema.ts is generated the same way from django-allauth's schema
 * (login, signup, email verification, password reset).
 *
 * So request paths, parameters and response shapes are checked by TypeScript.
 * If the backend renames a field, the apps fail to build instead of failing
 * in front of a customer.
 */
import createClient, { type Middleware } from 'openapi-fetch'

import type { components as authComponents, paths as authPaths } from './auth-schema'
import type { components, paths } from './schema'

export type { authComponents, authPaths, components, paths }

type Schemas = components['schemas']

// Short names for the shapes the apps use most.
export type Store = Schemas['Store']
export type StoreWithDistance = Schemas['StoreWithDistance']
export type StoreStatus = Schemas['StoreStatusEnum']
export type DeliveryCheck = Schemas['DeliveryCheck']
export type Menu = Schemas['Menu']
export type MenuCategory = Schemas['MenuCategory']
export type MenuProduct = Schemas['MenuProduct']
export type MenuGroup = Schemas['MenuGroup']
export type MenuModifier = Schemas['MenuModifier']
export type MenuNestedGroup = Schemas['MenuNestedGroup']
export type MenuOption = Schemas['MenuOption']
export type Profile = Schemas['Profile']
export type Address = Schemas['AddressOutput']
export type AddressInput = Schemas['AddressInputRequest']
export type Order = Schemas['Order']
export type OrderStatus = Schemas['OrderStatusEnum']
export type OrderSummary = Schemas['OrderSummary']
export type OrderSummaryPage = Schemas['PaginatedOrderSummaryList']
export type CheckoutInput = Schemas['CheckoutInputRequest']
export type CheckoutError = Schemas['CheckoutError']
export type CheckoutQuote = Schemas['CheckoutQuote']
export type PointsInfo = Schemas['PointsInfo']
export type MyPoints = Schemas['MyPoints']
export type PointsTransaction = Schemas['PointsTransaction']
export type StampCardInfo = Schemas['StampCardInfo']
export type MyStampCard = Schemas['MyStampCard']
export type LoyaltyInfo = Schemas['LoyaltyInfo']
export type GalleryPhoto = Schemas['GalleryPhoto']
export type Featured = Schemas['Featured']
export type Inquiry = Schemas['InquiryRequest']
export type PortalStore = Schemas['PortalStore']
export type PortalOrder = Schemas['PortalOrder']
export type PortalAction = Schemas['PortalActionEnum']
export type Board = Schemas['Board']
export type Stock = Schemas['Stock']
export type StockSection = Schemas['StockSection']
export type StockItem = Schemas['StockItem']

/** Thrown when the API answers with an error status (4xx/5xx). */
export class ApiError extends Error {
  readonly status: number
  readonly body: unknown

  constructor(status: number, body: unknown) {
    super(`API request failed with status ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

export interface ApiClientOptions {
  /** Where the API is: the website's own address, or the API's full URL (the mobile app). */
  baseUrl: string
  /** The current language ('el' or 'en'); the API answers in it. */
  getLanguage: () => string
  /**
   * Websites log in with a cookie, so requests that change something (POST,
   * PATCH, DELETE) must carry Django's CSRF token, proving they come from our
   * own pages. The mobile app uses a session token instead and leaves this out.
   */
  getCsrfToken?: () => string | undefined
  /**
   * The mobile app logs in with a session token (no cookies): it is sent in
   * the "X-Session-Token" header on every request.
   */
  getSessionToken?: () => string | null | undefined
}

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS']

function middleware({ getLanguage, getCsrfToken, getSessionToken }: ApiClientOptions): Middleware {
  return {
    // Runs before every request.
    onRequest({ request }) {
      request.headers.set('Accept-Language', getLanguage()) // answers in the current language
      const csrfToken = getCsrfToken?.()
      if (csrfToken && !SAFE_METHODS.includes(request.method)) {
        request.headers.set('X-CSRFToken', csrfToken)
      }
      const sessionToken = getSessionToken?.()
      if (sessionToken) request.headers.set('X-Session-Token', sessionToken)
      return request
    },
  }
}

// Look up fetch on every call rather than once at start-up, so tools that
// replace it (the fake API in tests) are picked up.
const lateFetch = (request: Request) => globalThis.fetch(request)

/** Our own API (/api/...). */
export function createApiClient(options: ApiClientOptions) {
  const client = createClient<paths>({ baseUrl: options.baseUrl, fetch: lateFetch })
  client.use(middleware(options))
  return client
}

/** The login/signup API of django-allauth (/_allauth/...), typed from its own schema. */
export function createAuthClient(options: ApiClientOptions) {
  const client = createClient<authPaths>({ baseUrl: options.baseUrl, fetch: lateFetch })
  client.use(middleware(options))
  return client
}

export type ApiClient = ReturnType<typeof createApiClient>
export type AuthClient = ReturnType<typeof createAuthClient>

/**
 * openapi-fetch returns { data, error } instead of throwing. Data-loading
 * libraries (TanStack Query) expect a thrown error, so this unwraps the result.
 */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (result.data === undefined) {
    throw new ApiError(result.response.status, result.error)
  }
  return result.data
}
