import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { AuthCard, FormErrors, PrimaryButton, TextField } from '../../components/forms'
import { LoadingState } from '../../components/states'
import { errorFor } from '../../lib/errors'
import { type FieldError, resendVerificationCode, verifyEmail } from '../../lib/auth'
import { safeNext } from './next'
import { useSession, useSetSession } from './session'

export function VerifyEmailPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const session = useSession()
  const setSession = useSetSession()
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<FieldError[]>([])
  const [pending, setPending] = useState(false)
  const [resent, setResent] = useState(false)

  if (session.isPending) return <LoadingState />
  const waitingForCode = session.data?.type === 'pending' && session.data.flow === 'verify_email'
  if (!waitingForCode) {
    return (
      <AuthCard title={t('account.verifyTitle')}>
        <p className="text-stone-700">{t('account.verifyNothingPending')}</p>
        <Link
          to="/account/login"
          className="mt-4 inline-block font-semibold text-brand-700 underline"
        >
          {t('account.login')}
        </Link>
      </AuthCard>
    )
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      const outcome = await verifyEmail(code.trim().toUpperCase())
      if (outcome.type === 'invalid') return setErrors(outcome.errors)
      setSession(outcome)
      if (outcome.type === 'authenticated') void navigate(next)
    } catch {
      setErrors([{ message: t('app.error') }])
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthCard title={t('account.verifyTitle')}>
      <p className="mb-4 text-stone-700">{t('account.verifyHint')}</p>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormErrors errors={errors} fields={['key']} />
        <TextField
          label={t('account.code')}
          autoComplete="one-time-code"
          inputMode="text"
          autoCapitalize="characters"
          placeholder="ABCD-EFGH"
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          error={errorFor(errors, 'key')}
        />
        <PrimaryButton pending={pending}>{t('account.verify')}</PrimaryButton>
      </form>
      <p className="mt-5 text-center text-sm">
        {resent ? (
          <span role="status">{t('account.codeResent')}</span>
        ) : (
          <button
            type="button"
            onClick={() => void resendVerificationCode().then(() => setResent(true))}
            className="font-semibold text-brand-700 underline"
          >
            {t('account.resendCode')}
          </button>
        )}
      </p>
    </AuthCard>
  )
}
