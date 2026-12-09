/** ✕ in a sheet's header: closes the whole sheet, like swiping it down. */
import { SymbolView } from 'expo-symbols'
import { useTranslation } from 'react-i18next'
import { Pressable } from 'react-native'

import { colors } from '../theme'

export function CloseButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('menu.close')}
      hitSlop={10}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.stone200 : colors.stone100,
      })}
    >
      <SymbolView
        name={{ ios: 'xmark', android: 'close' }}
        size={16}
        tintColor={colors.stone700}
        weight="bold"
      />
    </Pressable>
  )
}
