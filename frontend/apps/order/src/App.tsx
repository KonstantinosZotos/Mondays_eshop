import { useEffect, useState } from 'react'
import { fetchHealth, type HealthCheck } from './api/health'

// The three things the page can show while talking to the API.
type ApiStatus =
  { kind: 'loading' } | { kind: 'ready'; health: HealthCheck } | { kind: 'unreachable' }

function App() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>({ kind: 'loading' })

  useEffect(() => {
    // Cancel the request if the component unmounts before it finishes.
    const controller = new AbortController()

    fetchHealth(controller.signal)
      .then((health) => setApiStatus({ kind: 'ready', health }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error(error)
          setApiStatus({ kind: 'unreachable' })
        }
      })

    return () => controller.abort()
  }, [])

  return (
    <main className="page">
      <h1>Mondays</h1>
      <p>Online ordering is on its way.</p>
      <StatusLine apiStatus={apiStatus} />
    </main>
  )
}

function StatusLine({ apiStatus }: { apiStatus: ApiStatus }) {
  switch (apiStatus.kind) {
    case 'loading':
      return <p className="status">Checking API…</p>
    case 'unreachable':
      return <p className="status status--error">API: unreachable</p>
    case 'ready': {
      const { status, database } = apiStatus.health
      return (
        <p className={`status ${status === 'ok' ? 'status--ok' : 'status--error'}`}>
          API: {status.toUpperCase()} · Database: {database.toUpperCase()}
        </p>
      )
    }
  }
}

export default App
