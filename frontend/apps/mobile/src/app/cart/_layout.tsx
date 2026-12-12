/**
 * The cart's sheet has its own small stack: the cart, then checkout slides in
 * next to it (with a back button to change the cart), and after placing the
 * order its status replaces checkout. Every screen has ✕ to close the sheet.
 */
import { Stack } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { CloseButton } from '../../components/CloseButton'
import { colors, fonts } from '../../theme'

export default function CartLayout() {
  const { t } = useTranslation()
  return (
    <Stack
      screenOptions={({ navigation }) => ({
        headerTintColor: colors.brand700,
        headerTitleStyle: { fontFamily: fonts.bold, color: colors.stone900 },
        headerBackTitleStyle: { fontFamily: fonts.semibold },
        contentStyle: { backgroundColor: colors.stone50 },
        // ✕ closes the whole sheet. Its parent is the app's main stack, which
        // opened the sheet; going back inside the sheet would only step back.
        headerRight: () => <CloseButton onPress={() => navigation.getParent()?.goBack()} />,
      })}
    >
      <Stack.Screen
        name="index"
        options={{ title: t('cart.title'), headerBackVisible: false }} // ✕ closes
      />
      <Stack.Screen
        name="checkout"
        options={{ title: t('checkout.title'), headerBackTitle: t('cart.view') }}
      />
      <Stack.Screen
        name="placed/[id]"
        options={{
          title: t('tabs.orders'),
          headerBackVisible: false, // the cart is empty now: nothing to go back to
          gestureEnabled: false,
        }}
      />
    </Stack>
  )
}
