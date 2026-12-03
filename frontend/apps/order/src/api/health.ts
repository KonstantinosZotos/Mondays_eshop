// Typed call to the backend health check.
// Later these types are generated automatically from the Django API schema
// (packages/api-client), so they can never drift from the backend.

export type HealthState = 'ok' | 'error'

export interface HealthCheck {
  status: HealthState
  database: HealthState
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthCheck> {
  const response = await fetch('/api/health/', { signal })
  // The API answers 503 with a JSON body when the database is down,
  // so read the body for both 200 and 503.
  if (response.status !== 200 && response.status !== 503) {
    throw new Error(`Unexpected response from API: ${response.status}`)
  }
  return (await response.json()) as HealthCheck
}
