import type { FieldError } from '@mondays/web'
import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { Button, FormErrors, TextField } from '../components/ui'
import { splitErrors } from '../features/account/errors'
import { Form } from '../features/account/Form'
import { useSession } from '../features/account/session'
import { currentLanguage } from '../i18n'
import { auth } from '../lib/api'
import { space } from '../theme'

const FIELDS = ['first_name', 'last_name', 'email', 'phone', 'password'] as const
type Field = (typeof FIELDS)[number]

export default function SignupScreen() {
  const { t } = useTranslation()
  const { apply } = useSession()
  const [form, setForm] = useState<Record<Field, string>>({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    password: '',
  })
  const [errors, setErrors] = useState<FieldError[]>([])
  const [pending, setPending] = useState(false)
  const { byField, general } = splitErrors(errors, FIELDS)

  const field = (name: Field) => ({
    value: form[name],
    onChangeText: (value: string) => setForm({ ...form, [name]: value }),
    error: byField[name],
  })

  async function submit() {
    setPending(true)
    setErrors([])
    try {
      // Emails are sent in the language the customer is using right now.
      const outcome = await auth.signup({
        ...form,
        email: form.email.trim(),
        preferred_language: currentLanguage(),
      })
      if (outcome.type === 'invalid') return setErrors(outcome.errors)
      apply(outcome)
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
        label={t('account.firstName')}
        autoComplete="given-name"
        textContentType="givenName"
        {...field('first_name')}
      />
      <TextField
        label={t('account.lastName')}
        autoComplete="family-name"
        textContentType="familyName"
        {...field('last_name')}
      />
      <TextField
        label={t('account.email')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        {...field('email')}
      />
      <TextField
        label={t('account.phone')}
        hint={t('account.phoneHint')}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        {...field('phone')}
      />
      <TextField
        label={t('account.password')}
        hint={t('account.passwordHint')}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        {...field('password')}
      />
      <Button title={t('account.createAccount')} pending={pending} onPress={submit} />
      <View style={{ marginTop: space.lg }}>
        <Button
          title={`${t('account.haveAccount')} ${t('account.login')}`}
          variant="link"
          onPress={() => router.replace('/login')}
        />
      </View>
    </Form>
  )
}
