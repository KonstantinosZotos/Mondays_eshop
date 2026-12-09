/**
 * The cart's sheet has its own small stack: the cart, then checkout slides in
 * next to it (with a back button to change the cart), and after placing the
 * order its status replaces checkout, in the same sheet, with "Close".
 */
import { Stack } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Pressable } from 'react-native'

import { Text } from '../../components/ui'
import { colors, fonts } from '../../theme'

export default function CartLayout() {
  const { t } = useTranslation()
  return (
    <Stack
      screenOptions={{
        headerTintColor: colors.brand700,
        headerTitleStyle: { fontFamily: fonts.bold, color: colors.stone900 },
        headerBackTitleStyle: { fontFamily: fonts.semibold },
        contentStyle: { backgroundColor: colors.stone50 },
      }}
    >
      <Stack.Screen name="index" options={{ title: t('cart.title') }} />
      <Stack.Screen
        name="checkout"
        options={{ title: t('checkout.title'), headerBackTitle: t('cart.view') }}
      />
      <Stack.Screen
        name="placed/[id]"
        options={({ navigation }) => ({
          title: t('tabs.orders'),
          headerBackVisible: false, // the cart is empty now: nothing to go back to
          gestureEnabled: false,
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              // Close the whole sheet, like swiping it down. (The parent is the
              // app's main stack, which opened the sheet; going back inside the
              // sheet would only show the empty cart.)
              onPress={() => navigation.getParent()?.goBack()}
            >
              <Text weight="semibold" style={{ color: colors.brand700 }}>
                {t('menu.close')}
              </Text>
            </Pressable>
          ),
        })}
      />
    </Stack>
  )
}
