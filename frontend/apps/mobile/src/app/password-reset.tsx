/** Forgot password: email -> a code by email -> the code and a new password. */
import type { FieldError } from '@mondays/web'
import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, FormErrors, Notice, Text, TextField } from '../components/ui'
import { splitErrors } from '../features/account/errors'
import { Form } from '../features/account/Form'
import { useSession } from '../features/account/session'
import { auth } from '../lib/api'
import { space } from '../theme'

type Step = 'email' | 'code' | 'done'

export default function PasswordResetScreen() {
  const { t } = useTranslation()
  const { apply } = useSession()
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FieldError[]>([])
  const [pending, setPending] = useState(false)
  const { byField, general } = splitErrors(errors, ['email', 'key', 'password'])

  async function run(action: () => Promise<void>) {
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

  const requestCode = () =>
    run(async () => {
      const outcome = await auth.requestPasswordReset(email.trim())
      if (outcome.type === 'invalid') return setErrors(outcome.errors)
      setStep('code')
    })

  const savePassword = () =>
    run(async () => {
      const outcome = await auth.resetPassword(code.trim(), password)
      if (outcome.type === 'invalid') return setErrors(outcome.errors)
      if (outcome.type === 'authenticated') {
        apply(outcome)
        router.back()
      } else setStep('done')
    })

  return (
    <Form>
      <FormErrors messages={general} />
      {step === 'email' && (
        <>
          <Text style={{ marginBottom: space.lg }}>{t('account.resetHint')}</Text>
          <TextField
            label={t('account.email')}
            value={email}
            onChangeText={setEmail}
            error={byField.email}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            onSubmitEditing={requestCode}
          />
          <Button title={t('account.sendCode')} pending={pending} onPress={requestCode} />
        </>
      )}
      {step === 'code' && (
        <>
          <Notice>{t('account.resetCodeSent', { email: email.trim() })}</Notice>
          <TextField
            label={t('account.code')}
            value={code}
            onChangeText={setCode}
            error={byField.key}
            autoCapitalize="characters"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
          />
          <TextField
            label={t('account.newPassword')}
            hint={t('account.passwordHint')}
            value={password}
            onChangeText={setPassword}
            error={byField.password}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            onSubmitEditing={savePassword}
          />
          <Button title={t('account.savePassword')} pending={pending} onPress={savePassword} />
        </>
      )}
      {step === 'done' && (
        <>
          <Notice>{t('account.passwordChanged')}</Notice>
          <Button title={t('account.login')} onPress={() => router.replace('/login')} />
        </>
      )}
    </Form>
  )
}
