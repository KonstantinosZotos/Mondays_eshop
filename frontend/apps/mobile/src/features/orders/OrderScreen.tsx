/**
 * An order: shown right after checkout, and from the Orders tab. The status
 * in words with the promised time, the steps so far, what was ordered, and
 * "Cancel" while the store hasn't answered. It updates itself every 10 s
 * while the order is active.
 */
import { ApiError, type Order } from '@mondays/api'
import { formatPrice, formatTime, toCents } from '@mondays/web'
import { useTranslation } from 'react-i18next'
import { Alert, Linking, ScrollView, View } from 'react-native'

import { Button, ErrorState, Loading, Text } from '../../components/ui'
import { colors, radius, space } from '../../theme'
import { discountLabel } from '../cart/quote'
import { ACTIVE, useCancelOrder, useOrder } from './queries'
import { PushPrompt } from './PushPrompt'
import { useReorder } from './useReorder'

const FINISHED_BADLY: Order['status'][] = ['rejected', 'not_responded', 'cancelled']

export function OrderScreen({
  publicId,
  justPlaced = false,
}: {
  publicId: string
  justPlaced?: boolean
}) {
  const { t } = useTranslation()
  const order = useOrder(publicId)
  if (order.isPending) return <Loading />
  if (order.error instanceof ApiError && order.error.status === 404) {
    return (
      <View style={{ padding: space.xl }}>
        <Text>{t('order.notFound')}</Text>
      </View>
    )
  }
  if (order.isError) return <ErrorState onRetry={() => void order.refetch()} />
  return <OrderDetails order={order.data} justPlaced={justPlaced} />
}

function OrderDetails({ order, justPlaced }: { order: Order; justPlaced: boolean }) {
  const { t, i18n } = useTranslation()
  const money = (price: string) => formatPrice(toCents(price), order.currency, i18n.language)
  const time = (iso: string) => formatTime(iso, i18n.language)
  const bad = FINISHED_BADLY.includes(order.status)
  const showEstimate =
    order.estimated_at && ['accepted', 'ready', 'out_for_delivery'].includes(order.status)

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: space.lg, gap: space.lg }}
    >
      <View>
        <Text weight="bold" size={24} accessibilityRole="header">
          {t('order.thanks', { name: order.customer_name.split(' ')[0] })}
        </Text>
        <Text muted>{t('order.number', { number: order.number })}</Text>
      </View>

      <View
        accessibilityRole="summary"
        accessibilityLiveRegion="polite"
        style={{
          backgroundColor: bad ? colors.red50 : colors.brand50,
          borderRadius: radius.lg,
          padding: space.lg,
          gap: space.xs,
        }}
      >
        <Text weight="semibold" size={17} style={{ color: bad ? colors.red700 : colors.brand800 }}>
          {t(`order.status.${order.status}`, { store: order.store.name })}
        </Text>
        {showEstimate && order.estimated_at && (
          // The time is what the customer looks for: big, under a small label.
          // Screen readers hear the whole sentence ("Ready around 12:37").
          <View
            accessible
            accessibilityLabel={
              order.fulfilment === 'delivery'
                ? t('order.arrivesAround', { time: time(order.estimated_at) })
                : t('order.readyAround', { time: time(order.estimated_at) })
            }
            style={{ marginTop: space.sm }}
          >
            <Text
              weight="semibold"
              size={13}
              style={{ color: colors.brand800, textTransform: 'uppercase', letterSpacing: 1 }}
            >
              {order.fulfilment === 'delivery'
                ? t('mobile.arrivesAroundLabel')
                : t('mobile.readyAroundLabel')}
            </Text>
            <Text weight="extrabold" size={48} style={{ color: colors.brand700, lineHeight: 56 }}>
              {time(order.estimated_at)}
            </Text>
          </View>
        )}
        {!!order.rejection_reason && (
          <Text size={14}>
            {t('order.reason')}: {order.rejection_reason}
          </Text>
        )}
      </View>
      {justPlaced && <PushPrompt />}
      {order.points_earned > 0 && (
        <Text style={{ color: colors.brand700 }}>
          {t('points.earned', { count: order.points_earned })}
        </Text>
      )}
      {order.stamps_earned > 0 && (
        <Text style={{ color: colors.brand700 }}>
          {t('stamps.earned', { count: order.stamps_earned })}
        </Text>
      )}

      <Section title={t('order.timeline')}>
        {order.events.map((event, index) => (
          <View key={index} style={{ flexDirection: 'row', gap: space.md }}>
            <Text size={14} muted style={{ width: 48 }}>
              {time(event.created_at)}
            </Text>
            <Text size={14} style={{ flex: 1 }}>
              {event.event_type === 'placed'
                ? t('order.events.placed')
                : event.event_type === 'estimate_changed' && event.estimated_at
                  ? t('order.events.estimate_changed', { time: time(event.estimated_at) })
                  : t(`order.events.${event.to_status}`)}
            </Text>
          </View>
        ))}
      </Section>

      <Section title={t('order.details')}>
        <Text weight="semibold">{order.store.name}</Text>
        {order.fulfilment === 'delivery' ? (
          <Text size={14}>
            {order.delivery_street} {order.delivery_street_number}, {order.delivery_city} ·{' '}
            {t('account.floorShort', { floor: order.delivery_floor })} ·{' '}
            {order.delivery_doorbell_name}
          </Text>
        ) : (
          <Text size={14}>{order.store.address}</Text>
        )}
        <Text size={14} muted>
          {t(`checkout.paymentMethods.${order.payment_method}`)}
        </Text>
        <Button
          variant="link"
          title={`${t('order.storePhone')}: ${order.store.phone}`}
          onPress={() => void Linking.openURL(`tel:${order.store.phone}`)}
        />
      </Section>

      <Section title={t('cart.title')}>
        {order.items.map((item, index) => (
          <View
            key={index}
            style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}
          >
            <View style={{ flex: 1 }}>
              <Text>
                {item.quantity} × {item.product_name}
              </Text>
              {item.modifiers.length > 0 && (
                <Text size={13} muted>
                  {item.modifiers
                    .map((m) =>
                      m.children.length
                        ? `${m.modifier_name} (${m.children.map((c) => c.modifier_name).join(', ')})`
                        : m.modifier_name,
                    )
                    .join(', ')}
                </Text>
              )}
              {item.notes ? (
                <Text size={13} style={{ color: colors.stone600, fontStyle: 'italic' }}>
                  «{item.notes}»
                </Text>
              ) : null}
            </View>
            <Text>{money(item.line_total)}</Text>
          </View>
        ))}
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.stone100,
            paddingTop: space.sm,
            gap: space.xs,
          }}
        >
          <Row label={t('cart.subtotal')} value={money(order.subtotal)} />
          {order.discounts.map((discount) => (
            <Row
              key={`${discount.source}-${discount.description}`}
              label={discountLabel(t, discount)}
              value={`−${money(discount.amount)}`}
            />
          ))}
          {order.fulfilment === 'delivery' && (
            <Row label={t('cart.deliveryFee')} value={money(order.delivery_fee)} />
          )}
          <Row label={t('cart.total')} value={money(order.total)} strong />
        </View>
      </Section>

      {order.can_cancel && <CancelButton order={order} />}
      {!ACTIVE.includes(order.status) && <ReorderButton publicId={order.public_id} />}
    </ScrollView>
  )
}

function ReorderButton({ publicId }: { publicId: string }) {
  const { t } = useTranslation()
  const reorder = useReorder()
  return (
    <Button variant="secondary" title={t('reorder.button')} onPress={() => reorder(publicId)} />
  )
}

function CancelButton({ order }: { order: Order }) {
  const { t } = useTranslation()
  const cancel = useCancelOrder(order.public_id)
  return (
    <View style={{ gap: space.xs }}>
      <Button
        variant="secondary"
        title={t('order.cancel')}
        pending={cancel.isPending}
        onPress={() =>
          Alert.alert(t('order.confirmCancel'), undefined, [
            { text: t('account.cancel'), style: 'cancel' },
            { text: t('order.cancel'), style: 'destructive', onPress: () => cancel.mutate() },
          ])
        }
      />
      {cancel.isError && (
        <Text size={14} style={{ color: colors.red700 }}>
          {t('order.cancelFailed')}
        </Text>
      )}
    </View>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View
      accessibilityLabel={title}
      style={{
        backgroundColor: colors.white,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.stone200,
        padding: space.lg,
        gap: space.sm,
      }}
    >
      <Text weight="bold" size={17} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
      <Text weight={strong ? 'bold' : 'regular'} style={{ flexShrink: 1 }}>
        {label}
      </Text>
      <Text weight={strong ? 'bold' : 'semibold'}>{value}</Text>
    </View>
  )
}
