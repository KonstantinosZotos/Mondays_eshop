import type { FieldError } from '@mondays/web'
import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { Button, FormErrors, TextField } from '../components/ui'
import { splitErrors } from '../features/account/errors'
import { Form } from '../features/account/Form'
import { useSession } from '../features/account/session'
import { auth } from '../lib/api'
import { space } from '../theme'

export default function LoginScreen() {
  const { t } = useTranslation()
  const { apply } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FieldError[]>([])
  const [pending, setPending] = useState(false)
  const { byField, general } = splitErrors(errors, ['email', 'password'])

  async function submit() {
    setPending(true)
    setErrors([])
    try {
      const outcome = await auth.login(email.trim(), password)
      if (outcome.type === 'invalid') return setErrors(outcome.errors)
      apply(outcome)
      // An account whose email isn't verified yet gets a code first.
      if (outcome.type === 'pending') router.replace('/verify-email')
      else router.back()
    } catch {
      setErrors([{ message: t('app.error') }])
    } finally {
      setPending(false)
    }
  }

  return (
    <Form>
      <FormErrors messages={general} />
      <TextField
        label={t('account.email')}
        value={email}
        onChangeText={setEmail}
        error={byField.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
      />
      <TextField
        label={t('account.password')}
        value={password}
        onChangeText={setPassword}
        error={byField.password}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={submit}
      />
      <Button title={t('account.login')} pending={pending} onPress={submit} />
      <View style={{ marginTop: space.lg, gap: space.sm }}>
        <Button
          title={t('account.forgotPassword')}
          variant="link"
          onPress={() => router.replace('/password-reset')}
        />
        <Button
          title={`${t('account.noAccount')} ${t('account.signup')}`}
          variant="link"
          onPress={() => router.replace('/signup')}
        />
      </View>
    </Form>
  )
}
