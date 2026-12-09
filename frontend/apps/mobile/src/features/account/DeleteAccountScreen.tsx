/**
 * Deleting the account, with the password to confirm. It's permanent: the
 * account and its saved addresses are deleted (orders stay for the stores'
 * records, without the account).
 */
import { ApiError } from '@mondays/api'
import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from 'react-native'

import { Button, Text, TextField } from '../../components/ui'
import { api } from '../../lib/api'
import { sessionToken } from '../../lib/session'
import { colors, space } from '../../theme'
import { Form } from './Form'
import { useSession } from './session'

export function DeleteAccountScreen() {
  const { t } = useTranslation()
  const { logout } = useSession()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function deleteAccount() {
    setPending(true)
    setError('')
    try {
      const { response, error: body } = await api.POST('/api/v1/accounts/me/delete/', {
        body: { password },
      })
      if (!response.ok) throw new ApiError(response.status, body)
      sessionToken.set(null) // the session went with the account
      await logout().catch(() => {})
      router.back()
      Alert.alert(t('mobile.accountDeleted'))
    } catch (e) {
      const passwordError =
        e instanceof ApiError && e.status === 400
          ? (e.body as { password?: string[] } | undefined)?.password?.[0]
          : undefined
      setError(passwordError ?? t('app.error'))
    } finally {
      setPending(false)
    }
  }

  return (
    <Form>
      <Text style={{ marginBottom: space.lg }}>{t('account.deleteHint')}</Text>
      <TextField
        label={t('account.confirmWithPassword')}
        value={password}
        onChangeText={setPassword}
        error={error || undefined}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
      />
      <Button
        title={t('account.deleteForever')}
        pending={pending}
        disabled={!password}
        style={{ backgroundColor: colors.red700 }}
        onPress={() =>
          Alert.alert(t('account.deleteTitle'), t('account.deleteHint'), [
            { text: t('account.cancel'), style: 'cancel' },
            {
              text: t('account.deleteForever'),
              style: 'destructive',
              onPress: () => void deleteAccount(),
            },
          ])
        }
      />
    </Form>
  )
}
