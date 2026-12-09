/**
 * A stamp card's circles, as on the website: brown = stamps collected,
 * green = stamps this order will add (at checkout), white = still to collect.
 */
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { colors } from '../theme'

export function StampDots({
  stamps,
  required,
  upcoming = 0,
  small = false,
}: {
  stamps: number
  required: number
  upcoming?: number
  small?: boolean
}) {
  const { t } = useTranslation()
  const filled = Math.min(Math.max(stamps, 0), required)
  const coming = Math.min(upcoming, required - filled)
  const size = small ? 18 : 28
  return (
    <View
      accessible
      accessibilityLabel={
        coming > 0
          ? t('stamps.progressWithUpcoming', { stamps: filled, required, upcoming: coming })
          : t('stamps.progress', { stamps: filled, required })
      }
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: small ? 6 : 8 }}
    >
      {Array.from({ length: required }, (_, index) => {
        const collected = index < filled
        const next = !collected && index < filled + coming
        return (
          <View
            key={index}
            style={{
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: collected ? colors.cocoa500 : next ? colors.brand500 : colors.white,
              borderWidth: collected || next ? 0 : 1,
              borderColor: 'rgba(151, 91, 58, 0.4)', // the logo brown, faded
            }}
          />
        )
      })}
    </View>
  )
}
