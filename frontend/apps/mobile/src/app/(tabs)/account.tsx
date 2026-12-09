import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'

import { TabScreen } from '../../components/TabScreen'
import { Button, Loading, Text } from '../../components/ui'
import { LoginPrompt } from '../../features/account/LoginPrompt'
import { useSession } from '../../features/account/session'
import { chooseLanguage, type Language } from '../../i18n'
import { colors, radius, space } from '../../theme'

export default function AccountTab() {
  const { t } = useTranslation()
  const { session, logout } = useSession()
  return (
    <TabScreen title={t('tabs.account')}>
      {session.status === 'loading' && <Loading />}
      {session.status === 'anonymous' && <LoginPrompt />}
      {session.status === 'authenticated' && (
        <View style={{ gap: space.md }}>
          <Text weight="bold" size={18}>
            {session.user.display}
          </Text>
          <Text muted>{t('mobile.loggedInAs', { email: session.user.email })}</Text>
          <Button title={t('account.logout')} variant="secondary" onPress={() => void logout()} />
        </View>
      )}
      <LanguageChoice />
    </TabScreen>
  )
}

function LanguageChoice() {
  const { t, i18n } = useTranslation()
  const options: { language: Language; label: string }[] = [
    { language: 'el', label: t('mobile.greek') },
    { language: 'en', label: t('mobile.english') },
  ]
  return (
    <View style={{ marginTop: space.xxl }}>
      <Text weight="semibold" size={14} style={{ marginBottom: space.sm }}>
        {t('app.language')}
      </Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: space.sm }}>
        {options.map(({ language, label }) => {
          const selected = i18n.language === language
          return (
            <Pressable
              key={language}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => void chooseLanguage(language)}
              style={{
                paddingHorizontal: space.lg,
                paddingVertical: space.sm,
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: selected ? colors.brand700 : colors.stone300,
                backgroundColor: selected ? colors.brand50 : colors.white,
              }}
            >
              <Text
                weight="semibold"
                style={{ color: selected ? colors.brand800 : colors.stone700 }}
              >
                {label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
