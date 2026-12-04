/**
 * Typed client for the Mondays API.
 *
 * schema.ts is GENERATED from the backend's OpenAPI schema (openapi.yaml):
 *
 *   pnpm api:sync      (from frontend/: exports the schema from Django, then generates)
 *
 * so request paths, parameters and response shapes are checked by TypeScript.
 * If the backend renames a field, the apps fail to build instead of failing
 * in front of a customer.
 */
import createClient, { type Middleware } from 'openapi-fetch'

import type { components, paths } from './schema'

export type { components, paths }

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
}

export function createApiClient({ baseUrl, getLanguage }: ApiClientOptions) {
  const client = createClient<paths>({
    baseUrl,
    // Look up fetch on every call rather than once at start-up, so tools that
    // replace it (the fake API in tests) are picked up.
    fetch: (request) => globalThis.fetch(request),
  })

  // Runs before every request: ask for names and messages in the current language.
  const language: Middleware = {
    onRequest({ request }) {
      request.headers.set('Accept-Language', getLanguage())
      return request
    },
  }
  client.use(language)
  return client
}

export type ApiClient = ReturnType<typeof createApiClient>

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
