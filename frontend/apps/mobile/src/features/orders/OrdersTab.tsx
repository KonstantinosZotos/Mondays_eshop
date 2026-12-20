/**
 * The Orders tab: the customer's orders, newest first (tap one to follow it),
 * with "Order this again" on finished ones. Pull down to refresh.
 */
import type { OrderSummary } from '@mondays/api'
import { formatDateTime, formatPrice, toCents } from '@mondays/web'
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { FlatList, Pressable, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { Button, ErrorState, Loading, Text, Title } from '../../components/ui'
import { colors, radius, space } from '../../theme'
import { LoginPrompt } from '../account/LoginPrompt'
import { useSession } from '../account/session'
import { usePullRefresh, useRefreshOnFocus } from '../../lib/refresh'
import { ACTIVE, useMyOrders } from './queries'
import { useReorder } from './useReorder'

export function OrdersTab() {
  const { t } = useTranslation()
  const { session } = useSession()
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.stone50 }}>
      {session.status === 'authenticated' ? (
        <OrderList />
      ) : (
        <View style={{ padding: space.lg }}>
          <Title>{t('tabs.orders')}</Title>
          {session.status === 'loading' ? <Loading /> : <LoginPrompt />}
        </View>
      )}
    </SafeAreaView>
  )
}

function OrderList() {
  const { t } = useTranslation()
  const orders = useMyOrders()
  useRefreshOnFocus(orders.refetch) // statuses change while the tab is in the background
  const pull = usePullRefresh(orders.refetch)
  if (orders.isPending) return <Loading />
  if (orders.isError) return <ErrorState onRetry={() => void orders.refetch()} />
  const list = orders.data.pages.flatMap((page) => page.results)
  return (
    <FlatList
      data={list}
      keyExtractor={(order) => order.public_id}
      contentInsetAdjustmentBehavior="automatic" // clear of the floating iOS tab bar
      contentContainerStyle={{ padding: space.lg, gap: space.md }}
      ListHeaderComponent={<Title>{t('tabs.orders')}</Title>}
      ListEmptyComponent={<Text muted>{t('myOrders.empty')}</Text>}
      renderItem={({ item }) => <OrderRow order={item} />}
      refreshing={pull.refreshing}
      onRefresh={pull.onRefresh}
      onEndReached={() =>
        orders.hasNextPage && !orders.isFetchingNextPage && void orders.fetchNextPage()
      }
      ListFooterComponent={orders.isFetchingNextPage ? <Loading /> : undefined}
    />
  )
}

function OrderRow({ order }: { order: OrderSummary }) {
  const { t, i18n } = useTranslation()
  const reorder = useReorder()
  const active = ACTIVE.includes(order.status)
  const bad = ['rejected', 'not_responded', 'cancelled'].includes(order.status)
  return (
    <View
      style={{
        backgroundColor: colors.white,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: active ? colors.brand500 : colors.stone200,
      }}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(`/order/${order.public_id}`)}
        style={({ pressed }) => ({ padding: space.lg, gap: space.xs, opacity: pressed ? 0.85 : 1 })}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: space.sm,
          }}
        >
          <Text weight="bold" style={{ flexShrink: 1 }}>
            #{order.number} · {order.store_name}
          </Text>
          <View
            style={{
              borderRadius: radius.full,
              paddingHorizontal: space.sm,
              paddingVertical: 2,
              backgroundColor: active ? colors.brand100 : bad ? colors.red50 : colors.stone100,
            }}
          >
            <Text
              size={12}
              weight="semibold"
              style={{ color: active ? colors.brand800 : bad ? colors.red700 : colors.stone600 }}
            >
              {t(`myOrders.status.${order.status}`)}
            </Text>
          </View>
        </View>
        <Text size={14} muted>
          {formatDateTime(order.placed_at, i18n.language)} ·{' '}
          {formatPrice(toCents(order.total), order.currency, i18n.language)}
        </Text>
      </Pressable>
      {!active && (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.stone100,
            paddingHorizontal: space.lg,
          }}
        >
          <Button
            variant="link"
            title={t('reorder.button')}
            onPress={() => reorder(order.public_id)}
          />
        </View>
      )}
    </View>
  )
}
