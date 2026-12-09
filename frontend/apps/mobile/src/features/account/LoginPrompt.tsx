/** For tabs that need an account: why, and the login / signup buttons. */
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { Button, Text } from '../../components/ui'
import { space } from '../../theme'

export function LoginPrompt() {
  const { t } = useTranslation()
  return (
    <View style={{ gap: space.md }}>
      <Text style={{ marginBottom: space.sm }}>{t('mobile.loginToOrder')}</Text>
      <Button title={t('account.login')} onPress={() => router.push('/login')} />
      <Button
        title={t('account.signup')}
        variant="secondary"
        onPress={() => router.push('/signup')}
      />
    </View>
  )
}
