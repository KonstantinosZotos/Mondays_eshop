import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { AuthCard, FormErrors, PrimaryButton, TextField } from '../../components/forms'
import { currentLanguage } from '../../i18n'
import { errorFor } from '../../lib/errors'
import { type FieldError, signup } from '../../lib/auth'
import { safeNext } from './next'
import { useSetSession } from './session'

const FIELDS = ['first_name', 'last_name', 'email', 'phone', 'password'] as const
type Field = (typeof FIELDS)[number]

export function SignupPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const setSession = useSetSession()
  const [form, setForm] = useState<Record<Field, string>>({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    password: '',
  })
  const [errors, setErrors] = useState<FieldError[]>([])
  const [pending, setPending] = useState(false)

  const field = (name: Field) => ({
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [name]: e.target.value }),
    error: errorFor(errors, name),
  })

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      // Emails are sent in the language the customer is using right now.
      const outcome = await signup({ ...form, preferred_language: currentLanguage() })
      if (outcome.type === 'invalid') return setErrors(outcome.errors)
      setSession(outcome)
      void navigate(`/account/verify-email?next=${encodeURIComponent(next)}`)
    } catch {
      setErrors([{ message: t('app.error') }])
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthCard title={t('account.signup')}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormErrors errors={errors} fields={[...FIELDS]} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('account.firstName')}
            autoComplete="given-name"
            required
            {...field('first_name')}
          />
          <TextField
            label={t('account.lastName')}
            autoComplete="family-name"
            required
            {...field('last_name')}
          />
        </div>
        <TextField
          label={t('account.email')}
          type="email"
          autoComplete="email"
          required
          {...field('email')}
        />
        <TextField
          label={t('account.phone')}
          type="tel"
          autoComplete="tel"
          required
          hint={t('account.phoneHint')}
          {...field('phone')}
        />
        <TextField
          label={t('account.password')}
          type="password"
          autoComplete="new-password"
          required
          hint={t('account.passwordHint')}
          {...field('password')}
        />
        <PrimaryButton pending={pending}>{t('account.createAccount')}</PrimaryButton>
      </form>
      <p className="mt-5 text-center text-sm">
        {t('account.haveAccount')}{' '}
        <Link
          to={`/account/login?next=${encodeURIComponent(next)}`}
          className="font-semibold text-brand-700 underline"
        >
          {t('account.login')}
        </Link>
      </p>
    </AuthCard>
  )
}
