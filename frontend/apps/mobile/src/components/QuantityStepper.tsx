/** − 2 + : the quantity, between 1 (or 0 = remove, in the cart) and 99. */
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'

import { MAX_QUANTITY } from '../features/cart/cart'
import { colors, radius, space } from '../theme'
import { Text } from './ui'

export function QuantityStepper({
  value,
  onChange,
  min = 1,
  label,
}: {
  value: number
  onChange: (value: number) => void
  min?: number
  label?: string // whose quantity, for screen readers ("Quantity of Freddo")
}) {
  const { t } = useTranslation()
  const button = (sign: '−' | '+', disabled: boolean, next: number, name: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={() => onChange(next)}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.stone200 : colors.stone100,
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <Text weight="bold" size={20}>
        {sign}
      </Text>
    </Pressable>
  )
  return (
    <View
      accessibilityLabel={label ?? t('menu.quantity')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}
    >
      {button('−', value <= min, value - 1, t('menu.decrease'))}
      <Text
        weight="bold"
        size={17}
        style={{ minWidth: 24, textAlign: 'center' }}
        accessibilityLiveRegion="polite"
      >
        {value}
      </Text>
      {button('+', value >= MAX_QUANTITY, value + 1, t('menu.increase'))}
    </View>
  )
}
