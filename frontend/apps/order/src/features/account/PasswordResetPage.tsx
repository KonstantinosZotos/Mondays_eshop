import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { AuthCard, FormErrors, PrimaryButton, TextField } from '../../components/forms'
import { errorFor } from '../../lib/errors'
import { type FieldError, requestPasswordReset, resetPassword } from '../../lib/auth'
import { useSetSession } from './session'

type Stage = 'request' | 'confirm' | 'done'

/**
 * Two steps on one page: the email address, then the emailed code with the
 * new password. The answer is the same whether or not the email has an
 * account, so nobody can use this page to find out who is a customer.
 */
export function PasswordResetPage() {
  const { t } = useTranslation()
  const setSession = useSetSession()
  const [stage, setStage] = useState<Stage>('request')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FieldError[]>([])
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent, action: () => Promise<void>) {
    event.preventDefault()
    setPending(true)
    setErrors([])
    try {
      await action()
    } catch {
      setErrors([{ message: t('app.error') }])
    } finally {
      setPending(false)
    }
  }

  const requestCode = (event: FormEvent) =>
    submit(event, async () => {
      const outcome = await requestPasswordReset(email)
      if (outcome.type === 'invalid') return setErrors(outcome.errors)
      setStage('confirm')
    })

  const confirm = (event: FormEvent) =>
    submit(event, async () => {
      const outcome = await resetPassword(code.trim().toUpperCase(), password)
      if (outcome.type === 'invalid') return setErrors(outcome.errors)
      setSession(outcome)
      setStage('done')
    })

  return (
    <AuthCard title={t('account.resetTitle')}>
      {stage === 'request' && (
        <form onSubmit={requestCode} className="space-y-4" noValidate>
          <p className="text-stone-700">{t('account.resetHint')}</p>
          <FormErrors errors={errors} fields={['email']} />
          <TextField
            label={t('account.email')}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errorFor(errors, 'email')}
          />
          <PrimaryButton pending={pending}>{t('account.sendCode')}</PrimaryButton>
        </form>
      )}

      {stage === 'confirm' && (
        <form onSubmit={confirm} className="space-y-4" noValidate>
          <p className="text-stone-700">{t('account.resetCodeSent', { email })}</p>
          <FormErrors errors={errors} fields={['key', 'password']} />
          <TextField
            label={t('account.code')}
            autoComplete="one-time-code"
            autoCapitalize="characters"
            placeholder="ABCD-EFGH"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            error={errorFor(errors, 'key')}
          />
          <TextField
            label={t('account.newPassword')}
            type="password"
            autoComplete="new-password"
            required
            hint={t('account.passwordHint')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errorFor(errors, 'password')}
          />
          <PrimaryButton pending={pending}>{t('account.savePassword')}</PrimaryButton>
        </form>
      )}

      {stage === 'done' && (
        <div role="status">
          <p className="text-stone-700">{t('account.passwordChanged')}</p>
          <Link
            to="/account/login"
            className="mt-4 inline-block font-semibold text-brand-700 underline"
          >
            {t('account.login')}
          </Link>
        </div>
      )}
    </AuthCard>
  )
}
