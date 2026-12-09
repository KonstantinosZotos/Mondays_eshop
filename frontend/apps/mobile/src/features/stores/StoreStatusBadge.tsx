/** "Open" / "Closed" / "Paused" next to a store's name. */
import type { Store } from '@mondays/api'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { Text } from '../../components/ui'
import { colors, radius, space } from '../../theme'

export function StoreStatusBadge({ status }: { status: Store['status'] }) {
  const { t } = useTranslation()
  const open = status === 'open'
  return (
    <View
      style={{
        backgroundColor: open ? colors.brand100 : colors.stone100,
        borderRadius: radius.full,
        paddingHorizontal: space.sm,
        paddingVertical: 2,
      }}
    >
      <Text weight="semibold" size={12} style={{ color: open ? colors.brand800 : colors.stone600 }}>
        {t(`stores.${status}`)}
      </Text>
    </View>
  )
}
