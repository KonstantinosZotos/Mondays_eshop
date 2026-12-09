/** After signup (or logging in unverified): the code we emailed. */
import type { FieldError } from '@mondays/web'
import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { Button, FormErrors, Notice, Text, TextField } from '../components/ui'
import { splitErrors } from '../features/account/errors'
import { Form } from '../features/account/Form'
import { useSession } from '../features/account/session'
import { auth } from '../lib/api'
import { space } from '../theme'

export default function VerifyEmailScreen() {
  const { t } = useTranslation()
  const { apply } = useSession()
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<FieldError[]>([])
  const [pending, setPending] = useState(false)
  const [resent, setResent] = useState(false)
  const { byField, general } = splitErrors(errors, ['key'])

  async function submit() {
    setPending(true)
    setErrors([])
    try {
      const outcome = await auth.verifyEmail(code.trim())
      if (outcome.type === 'invalid') return setErrors(outcome.errors)
      apply(outcome)
      if (outcome.type === 'authenticated') router.back()
      else setErrors([{ message: t('account.verifyNothingPending') }])
    } catch {
      setErrors([{ message: t('app.error') }])
    } finally {
      setPending(false)
    }
  }

  async function resend() {
    await auth.resendVerificationCode().catch(() => {})
    setResent(true)
  }

  return (
    <Form>
      <Text style={{ marginBottom: space.lg }}>{t('account.verifyHint')}</Text>
      {resent && <Notice>{t('account.codeResent')}</Notice>}
      <FormErrors messages={general} />
      <TextField
        label={t('account.code')}
        value={code}
        onChangeText={setCode}
        error={byField.key}
        autoCapitalize="characters"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        onSubmitEditing={submit}
      />
      <Button title={t('account.verify')} pending={pending} onPress={submit} />
      <View style={{ marginTop: space.lg }}>
        <Button title={t('account.resendCode')} variant="link" onPress={resend} />
      </View>
    </Form>
  )
}
