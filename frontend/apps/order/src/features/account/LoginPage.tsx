import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { AuthCard, FormErrors, PrimaryButton, TextField } from '../../components/forms'
import { errorFor } from '../../lib/errors'
import { type FieldError, login } from '../../lib/auth'
import { safeNext } from './next'
import { useSetSession } from './session'

export function LoginPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const setSession = useSetSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FieldError[]>([])
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      const outcome = await login(email, password)
      if (outcome.type === 'invalid') return setErrors(outcome.errors)
      setSession(outcome)
      // An unverified email gets a new code; the customer types it on the next page.
      if (outcome.type === 'pending' && outcome.flow === 'verify_email') {
        return void navigate(`/account/verify-email?next=${encodeURIComponent(next)}`)
      }
      void navigate(next)
    } catch {
      setErrors([{ message: t('app.error') }])
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthCard title={t('account.login')}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormErrors errors={errors} fields={['email', 'password']} />
        <TextField
          label={t('account.email')}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errorFor(errors, 'email')}
        />
        <TextField
          label={t('account.password')}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errorFor(errors, 'password')}
        />
        <PrimaryButton pending={pending}>{t('account.login')}</PrimaryButton>
      </form>
      <div className="mt-5 space-y-2 text-center text-sm">
        <p>
          <Link to="/account/password/reset" className="font-semibold text-brand-700 underline">
            {t('account.forgotPassword')}
          </Link>
        </p>
        <p>
          {t('account.noAccount')}{' '}
          <Link
            to={`/account/signup?next=${encodeURIComponent(next)}`}
            className="font-semibold text-brand-700 underline"
          >
            {t('account.signup')}
          </Link>
        </p>
      </div>
    </AuthCard>
  )
}
