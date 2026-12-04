import type { FieldError } from '@mondays/web'
import { type FormEvent, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'

import { Spinner } from '../../components/Spinner'
import { auth } from '../../lib/api'
import { T } from '../../texts'
import { useSession, useSetSession } from './queries'

/**
 * Staff log in with the account HQ created for them. The first time, allauth
 * emails a code to confirm the email address; it is typed here too.
 */
export function LoginPage() {
  const navigate = useNavigate()
  const session = useSession()
  const setSession = useSetSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<FieldError[]>([])
  const [pending, setPending] = useState(false)

  if (session.isPending) return <Spinner />
  if (session.data?.type === 'authenticated') return <Navigate to="/" replace />
  const needsCode = session.data?.type === 'pending' && session.data.flow === 'verify_email'

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    setErrors([])
    try {
      const outcome = needsCode
        ? await auth.verifyEmail(code.trim().toUpperCase())
        : await auth.login(email, password)
      if (outcome.type === 'invalid') return setErrors(outcome.errors)
      setSession(outcome)
      if (outcome.type === 'authenticated') void navigate('/', { replace: true })
    } catch {
      setErrors([{ message: T.error }])
    } finally {
      setPending(false)
    }
  }

  const input =
    'w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-lg outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-200'
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="mb-6 text-center text-2xl font-bold">{T.appName}</h1>
      <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-3xl bg-white p-6 shadow-sm">
        {errors.length > 0 && (
          <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
            {errors.map((error) => (
              <p key={error.message}>{error.message}</p>
            ))}
          </div>
        )}
        {needsCode ? (
          <>
            <p className="text-stone-700">{T.verifyHint}</p>
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">{T.code}</span>
              <input
                className={input}
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
          </>
        ) : (
          <>
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">{T.email}</span>
              <input
                className={input}
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">{T.password}</span>
              <input
                className={input}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          </>
        )}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-full bg-brand-700 py-3 text-lg font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
        >
          {needsCode ? T.verify : T.login}
        </button>
      </form>
    </main>
  )
}
