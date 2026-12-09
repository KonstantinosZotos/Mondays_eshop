/**
 * The checkout's extras, all decided by the server's quote: a coupon code,
 * points (earned, balance, pay with them) and stamp cards (progress, and a
 * full card's free product, applied automatically with "not now" to keep it).
 */
import type { CheckoutQuote, PointsInfo, StampCardInfo } from '@mondays/api'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Switch, View } from 'react-native'

import { StampDots } from '../../components/StampDots'
import { Button, Text, TextField } from '../../components/ui'
import { colors, radius, space } from '../../theme'

type Money = (price: string) => string

export function CouponBox({
  code,
  onCode,
  quote,
  money,
}: {
  code: string
  onCode: (code: string) => void
  quote: CheckoutQuote | undefined
  money: Money
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')

  if (code) {
    const discount = quote?.discounts.find((d) => d.source === 'coupon')
    return (
      <View style={{ gap: space.xs }}>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Text weight="semibold">{t('cart.coupon', { code })}</Text>
          <Button variant="link" title={t('checkout.removeCoupon')} onPress={() => onCode('')} />
        </View>
        {discount && (
          <Text size={14} style={{ color: colors.brand700 }}>
            {t('checkout.couponSaves', { amount: money(discount.amount) })}
          </Text>
        )}
        {quote?.coupon_error && (
          <Text size={14} style={{ color: colors.amber800 }}>
            {quote.coupon_error.message}
          </Text>
        )}
      </View>
    )
  }
  if (!open)
    return <Button variant="link" title={t('checkout.haveCoupon')} onPress={() => setOpen(true)} />

  const apply = () => typed.trim() && onCode(typed.trim().toUpperCase())
  return (
    <View>
      <TextField
        label={t('checkout.couponCode')}
        value={typed}
        onChangeText={setTyped}
        autoCapitalize="characters"
        autoCorrect={false}
        onSubmitEditing={apply}
      />
      <Button variant="secondary" title={t('checkout.applyCoupon')} onPress={apply} />
    </View>
  )
}

export function PointsBox({
  points,
  usePoints,
  onUsePoints,
  money,
}: {
  points: PointsInfo
  usePoints: boolean
  onUsePoints: (use: boolean) => void
  money: Money
}) {
  const { t } = useTranslation()
  if (points.balance === null) return null // only for logged-in customers, which app customers are
  return (
    <View style={{ gap: space.xs }}>
      <Text size={14} style={{ color: colors.brand800 }}>
        {t('points.willEarn', { count: points.will_earn })}
        {points.welcome_bonus > 0 && ` ${t('points.plusWelcome', { count: points.welcome_bonus })}`}
      </Text>
      <Text size={14} muted>
        {t('points.balance', { count: points.balance })}
        {points.balance_value &&
          Number(points.balance_value) > 0 &&
          ` (${money(points.balance_value)})`}
      </Text>
      {points.redeemable_points > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Switch
            value={usePoints}
            onValueChange={onUsePoints}
            trackColor={{ true: colors.brand700 }}
            accessibilityLabel={t('points.use', {
              count: points.redeemable_points,
              amount: money(points.redeemable_amount),
            })}
          />
          <Text style={{ flex: 1 }}>
            {t('points.use', {
              count: points.redeemable_points,
              amount: money(points.redeemable_amount),
            })}
          </Text>
        </View>
      ) : (
        // null: points can only be collected for now, so nothing to explain
        points.redeem_from_amount !== null && (
          <Text size={14} muted>
            {points.balance < points.min_points_to_redeem
              ? t('points.minimum', { count: points.min_points_to_redeem })
              : t('points.fromAmount', { amount: money(points.redeem_from_amount) })}
          </Text>
        )
      )}
    </View>
  )
}

export function StampCardsBox({
  cards,
  saved,
  onSave,
  money,
}: {
  cards: StampCardInfo[]
  saved: number[]
  onSave: (saved: number[]) => void
  money: Money
}) {
  const { t } = useTranslation()
  const keep = (id: number) => onSave([...saved, id])
  const applyNow = (id: number) => onSave(saved.filter((other) => other !== id))
  return (
    <View style={{ gap: space.md }}>
      {cards.map((card) =>
        card.stamps === null ? null : (
          <View
            key={card.program_id}
            accessibilityLabel={card.name}
            style={{
              backgroundColor: colors.brand50,
              borderRadius: radius.md,
              padding: space.md,
              gap: space.xs,
            }}
          >
            <Text weight="semibold">{card.name}</Text>
            <StampDots
              // With the reward used now, the card starts again from what's left over.
              stamps={card.reward === 'applied' ? card.stamps - card.stamps_required : card.stamps}
              upcoming={card.will_earn}
              required={card.stamps_required}
              small
            />
            {card.will_earn > 0 && (
              <Text size={14} style={{ color: colors.brand800 }}>
                {t('stamps.willEarn', { count: card.will_earn })}
              </Text>
            )}
            {card.reward === 'applied' && (
              <>
                <Text size={14} style={{ color: colors.brand800 }}>
                  🎁 {t('stamps.applied', { product: card.reward_product })}{' '}
                  {card.reward_amount && `(−${money(card.reward_amount)})`}
                </Text>
                <Button
                  variant="link"
                  title={t('stamps.notNow')}
                  onPress={() => keep(card.program_id)}
                />
              </>
            )}
            {card.reward === 'saved' && (
              <>
                <Text size={14}>{t('stamps.saved', { product: card.reward_product })}</Text>
                <Button
                  variant="link"
                  title={t('stamps.useNow')}
                  onPress={() => applyNow(card.program_id)}
                />
              </>
            )}
            {card.reward === 'no_item' && <Text size={14}>{t('stamps.noItem')}</Text>}
            {card.reward === 'blocked' && <Text size={14}>{t('stamps.blocked')}</Text>}
          </View>
        ),
      )}
    </View>
  )
}
