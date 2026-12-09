/**
 * A fake API for tests: each test lists the answers it needs, by method and
 * path, and can check what the app sent (body and headers).
 */
type Handler = (request: { body: unknown; headers: Headers }) => { status?: number; body: unknown }

export interface SentRequest {
  method: string
  path: string
  url: string // path and query
  body: unknown
  headers: Headers
}

export function fakeApi(routes: Record<string, Handler>): SentRequest[] {
  const sent: SentRequest[] = []
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const { pathname: path, search } = new URL(request.url)
    const text = await request.text()
    const body = text ? JSON.parse(text) : undefined
    sent.push({ method: request.method, path, url: path + search, body, headers: request.headers })
    const handler = routes[`${request.method} ${path}`]
    if (!handler) return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 })
    const answer = handler({ body, headers: request.headers })
    const status = answer.status ?? 200
    if (status === 204) return new Response(null, { status }) // "No Content": no body allowed
    return new Response(JSON.stringify(answer.body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  }) as typeof fetch
  return sent
}
