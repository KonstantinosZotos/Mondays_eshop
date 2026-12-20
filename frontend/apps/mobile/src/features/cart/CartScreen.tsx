/**
 * The cart: lines with quantities, the server's totals (discounts, delivery
 * fee), and how far the cart is from the delivery minimum.
 */
import type { components } from '@mondays/api'
import { formatPrice, toCents } from '@mondays/web'
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { QuantityStepper } from '../../components/QuantityStepper'
import { Button, Text } from '../../components/ui'
import { colors, radius, space } from '../../theme'
import { useSession } from '../account/session'
import { useOrderSetup } from '../stores/OrderSetup'
import { type CartLine, cartSubtotal } from './cart'
import { useCart } from './CartProvider'
import { discountLabel, useQuote } from './quote'

type QuotedLine = components['schemas']['QuotedLine']

export function CartScreen() {
  const { t, i18n } = useTranslation()
  const insets = useSafeAreaInsets()
  const { cart, dispatch } = useCart()
  const { setup } = useOrderSetup()
  const { session } = useSession()
  const storeSlug = setup?.storeSlug ?? ''
  const fulfilment = setup?.fulfilment ?? 'pickup'
  const lines = cart.storeSlug === storeSlug ? cart.lines : []
  const quote = useQuote(storeSlug, fulfilment, lines)
  const money = (cents: number) => formatPrice(cents, cart.currency, i18n.language)

  if (lines.length === 0) {
    return (
      <View
        style={{
          flex: 1,
          padding: space.xl,
          alignItems: 'center',
          justifyContent: 'center',
          gap: space.lg,
        }}
      >
        <Text muted>{t('cart.empty')}</Text>
        <Button title={t('cart.backToMenu')} variant="secondary" onPress={() => router.back()} />
      </View>
    )
  }

  // The quote answers for the cart that was sent; while a newer one loads,
  // only trust lines that still match (same product and quantity).
  const quoted = (line: CartLine, index: number): QuotedLine | undefined => {
    const candidate = quote.data?.lines[index]
    return candidate?.product_id === line.productId && candidate.quantity === line.quantity
      ? candidate
      : undefined
  }
  const data = quote.data
  const toMinimum = data ? toCents(data.amount_to_minimum) : 0

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: space.lg, gap: space.md }}
      >
        <Text muted size={14}>
          {fulfilment === 'delivery' ? t('setup.delivery') : t('setup.pickup')}
        </Text>
        {lines.map((line, index) => {
          const q = quoted(line, index)
          const unavailable = Boolean(q?.error_code)
          return (
            <View
              key={line.key}
              style={{
                backgroundColor: colors.white,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.stone200,
                padding: space.md,
                gap: space.sm,
              }}
            >
              <View style={{ flexDirection: 'row', gap: space.md }}>
                <View style={{ flex: 1 }}>
                  <Text
                    weight="bold"
                    style={
                      unavailable
                        ? { textDecorationLine: 'line-through', color: colors.stone500 }
                        : undefined
                    }
                  >
                    {line.name}
                  </Text>
                  {!!line.summary && (
                    <Text size={14} muted>
                      {line.summary}
                    </Text>
                  )}
                  {!!line.notes && (
                    <Text size={14} style={{ color: colors.stone600, fontStyle: 'italic' }}>
                      «{line.notes}»
                    </Text>
                  )}
                </View>
                {!unavailable && (
                  <Text weight="semibold">
                    {money(q?.total ? toCents(q.total) : line.unitPrice * line.quantity)}
                  </Text>
                )}
              </View>
              {unavailable ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: space.md,
                  }}
                >
                  <Text size={14} style={{ color: colors.amber800, flex: 1 }}>
                    {q?.error_message}
                  </Text>
                  <Button
                    variant="link"
                    title={t('cart.remove')}
                    onPress={() => dispatch({ type: 'remove', key: line.key })}
                  />
                </View>
              ) : (
                <QuantityStepper
                  value={line.quantity}
                  min={0}
                  label={t('cart.quantityOf', { name: line.name })}
                  onChange={(quantity) =>
                    dispatch({ type: 'setQuantity', key: line.key, quantity })
                  }
                />
              )}
            </View>
          )
        })}

        <View style={{ gap: space.sm, marginTop: space.sm }}>
          <Row
            label={t('cart.subtotal')}
            value={money(data ? toCents(data.subtotal) : cartSubtotal(lines))}
          />
          {fulfilment === 'delivery' && data && (
            <Row label={t('cart.deliveryFee')} value={money(toCents(data.delivery_fee))} />
          )}
          {data?.discounts.map((discount) => (
            <Row
              key={`${discount.source}-${discount.description}`}
              label={discountLabel(t, discount)}
              value={`−${money(toCents(discount.amount))}`}
              highlight
            />
          ))}
          {data && <Row label={t('cart.total')} value={money(toCents(data.total))} strong />}
        </View>

        {fulfilment === 'delivery' && toMinimum > 0 && data && (
          <Text size={14} style={{ color: colors.amber800 }}>
            {t('cart.toMinimum', {
              amount: money(toMinimum),
              minimum: money(toCents(data.min_order_for_delivery)),
            })}
          </Text>
        )}
        {data?.problems.includes('store_not_open') && (
          <Text size={14} weight="semibold" style={{ color: colors.red700 }}>
            {t('cart.storeNotOpen')}
          </Text>
        )}
        {data?.problems.includes('fulfilment_unavailable') && (
          <Text size={14} style={{ color: colors.amber800 }}>
            {fulfilment === 'delivery'
              ? t('cart.deliveryUnavailable')
              : t('cart.pickupUnavailable')}
          </Text>
        )}
      </ScrollView>
      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: colors.stone200,
          backgroundColor: colors.white,
          padding: space.lg,
          paddingBottom: Math.max(insets.bottom, space.lg),
          gap: space.xs,
        }}
      >
        <Button
          title={
            fulfilment === 'delivery' && toMinimum > 0 && data
              ? t('cart.belowMinimum', {
                  amount: money(toMinimum),
                  minimum: money(toCents(data.min_order_for_delivery)),
                })
              : t('cart.checkout')
          }
          disabled={!data?.can_checkout || quote.isFetching}
          onPress={() =>
            router.push(session.status === 'authenticated' ? '/cart/checkout' : '/login')
          }
        />
        {session.status !== 'authenticated' && (
          <Text size={12} muted style={{ textAlign: 'center' }}>
            {t('mobile.loginToCheckout')}
          </Text>
        )}
      </View>
    </View>
  )
}

function Row({
  label,
  value,
  strong,
  highlight,
}: {
  label: string
  value: string
  strong?: boolean
  highlight?: boolean
}) {
  const color = highlight ? colors.brand700 : colors.stone900
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
      <Text
        weight={strong ? 'bold' : 'regular'}
        size={strong ? 18 : 16}
        style={{ color, flexShrink: 1 }}
      >
        {label}
      </Text>
      <Text weight={strong ? 'bold' : 'semibold'} size={strong ? 18 : 16} style={{ color }}>
        {value}
      </Text>
    </View>
  )
}
