/**
 * "Notify me?" right after the first order: asking with a reason gets far
 * more "yes" than asking when the app opens. Shown once; "Not now" is final
 * too (the phone's Settings can still turn notifications on).
 */
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { Button, Text } from '../../components/ui'
import {
  askedForPush,
  askPermission,
  canAskForPush,
  logPushError,
  registerPushToken,
} from '../../lib/push'
import { colors, radius, space } from '../../theme'

export function PushPrompt() {
  const { t } = useTranslation()
  const [state, setState] = useState<'hidden' | 'ask' | 'on'>('hidden')

  useEffect(() => {
    if (askedForPush.get()) return
    void canAskForPush().then((canAsk) => canAsk && setState('ask'))
  }, [])

  async function answer(yes: boolean) {
    askedForPush.set('yes')
    if (!yes) return setState('hidden')
    const granted = await askPermission()
    setState(granted ? 'on' : 'hidden')
    if (granted) await registerPushToken().catch(logPushError)
  }

  if (state === 'hidden') return null
  return (
    <View
      style={{
        backgroundColor: colors.brand50,
        borderRadius: radius.lg,
        padding: space.lg,
        gap: space.md,
      }}
    >
      {state === 'on' ? (
        <Text style={{ color: colors.brand800 }}>🔔 {t('mobile.pushOn')}</Text>
      ) : (
        <>
          <Text weight="semibold">🔔 {t('mobile.pushAsk')}</Text>
          <Button title={t('mobile.pushYes')} onPress={() => void answer(true)} />
          <Button
            title={t('mobile.pushNotNow')}
            variant="link"
            onPress={() => void answer(false)}
          />
        </>
      )}
    </View>
  )
}
