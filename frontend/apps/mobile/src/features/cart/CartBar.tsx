/**
 * "Cart · 3 items · €7.20" at the bottom of the menu, once something is in it.
 * It floats just above the tab bar: `bottom` is the space the phone keeps
 * for it (the safe area's bottom inset, which includes the tab bar on iOS).
 */
import { formatPrice } from '@mondays/web'
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'

import { Text } from '../../components/ui'
import { colors, radius, space } from '../../theme'
import { cartCount, cartSubtotal } from './cart'
import { useCart } from './CartProvider'

export const CART_BAR_HEIGHT = 68 // the bar and its margin, kept clear at the end of the menu

export function CartBar({ storeSlug, bottom }: { storeSlug: string; bottom: number }) {
  const { t, i18n } = useTranslation()
  const { cart } = useCart()
  const lines = cart.storeSlug === storeSlug ? cart.lines : []
  if (lines.length === 0) return null
  const count = cartCount(lines)
  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: bottom + space.sm,
        paddingHorizontal: space.lg,
      }}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/cart')}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: colors.brand700,
          borderRadius: radius.full,
          paddingHorizontal: space.xl,
          minHeight: 52,
          opacity: pressed ? 0.85 : 1,
          // a soft shadow lifts it above the menu behind it
          shadowColor: '#000',
          shadowOpacity: 0.15,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
          elevation: 4,
        })}
      >
        <Text weight="bold" style={{ color: colors.white }}>
          {t('cart.view')} · {t('cart.items', { count })}
        </Text>
        <Text weight="bold" style={{ color: colors.white }}>
          {formatPrice(cartSubtotal(lines), cart.currency, i18n.language)}
        </Text>
      </Pressable>
    </View>
  )
}
