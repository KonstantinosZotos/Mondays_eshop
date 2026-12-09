/** The stores as a list to tap: name, address and whether it's open now. */
import type { Store } from '@mondays/api'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'

import { ErrorState, Loading, Text } from '../../components/ui'
import { colors, radius, space } from '../../theme'
import { useStores } from './queries'

export function StoreList({
  chosen,
  onPick,
}: {
  chosen?: string | null
  onPick: (slug: string) => void
}) {
  const stores = useStores()
  if (stores.isPending) return <Loading />
  if (stores.isError) return <ErrorState onRetry={() => void stores.refetch()} />
  return (
    <View style={{ gap: space.md }}>
      {stores.data.map((store) => (
        <StoreCard
          key={store.slug}
          store={store}
          chosen={store.slug === chosen}
          onPress={() => onPick(store.slug)}
        />
      ))}
    </View>
  )
}

function StoreCard({
  store,
  chosen,
  onPress,
}: {
  store: Store
  chosen: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: chosen }}
      style={({ pressed }) => ({
        backgroundColor: colors.white,
        borderRadius: radius.lg,
        padding: space.lg,
        borderWidth: chosen ? 2 : 1,
        borderColor: chosen ? colors.brand700 : colors.stone200,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: space.sm,
        }}
      >
        <Text weight="bold" size={17} style={{ flexShrink: 1 }}>
          {store.name}
        </Text>
        <StoreStatusBadge status={store.status} />
      </View>
      <Text muted size={14} style={{ marginTop: space.xs }}>
        {store.address}
      </Text>
    </Pressable>
  )
}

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
