/**
 * The four tabs at the bottom. NativeTabs draws the phone's own tab bar
 * (Material on Android, the iOS bar on iPhones), so it looks at home on both.
 */
import { NativeTabs } from 'expo-router/native-tabs'
import { useTranslation } from 'react-i18next'

import { colors } from '../../theme'

export default function TabsLayout() {
  const { t } = useTranslation()
  return (
    <NativeTabs
      tintColor={colors.brand700}
      backgroundColor={colors.white}
      indicatorColor={colors.brand100}
      iconColor={{ default: colors.stone500, selected: colors.brand700 }}
      labelStyle={{ default: { color: colors.stone600 }, selected: { color: colors.brand700 } }}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf="cup.and.saucer.fill" md="restaurant_menu" />
        <NativeTabs.Trigger.Label>{t('tabs.menu')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="orders">
        <NativeTabs.Trigger.Icon sf="bag.fill" md="receipt_long" />
        <NativeTabs.Trigger.Label>{t('tabs.orders')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="rewards">
        <NativeTabs.Trigger.Icon sf="gift.fill" md="redeem" />
        <NativeTabs.Trigger.Label>{t('tabs.rewards')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="account">
        <NativeTabs.Trigger.Icon sf="person.fill" md="person" />
        <NativeTabs.Trigger.Label>{t('tabs.account')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  )
}
