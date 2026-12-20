/**
 * Checkout: contact details (from the account), delivery details, payment,
 * notes, coupon, points and stamps, then "Place order". The server prices the
 * order again and checks everything; this screen shows the server's totals
 * (the quote) and its answer. App orders need a logged-in customer (verified
 * email), which is why the app has no bot check (see ADR 0023).
 */
import { ApiError, type CheckoutError, type components, unwrap } from '@mondays/api'
import { type FieldError, errorFor, fieldErrors, formatPrice, toCents } from '@mondays/web'
import { useQueryClient } from '@tanstack/react-query'
import { randomUUID } from 'expo-crypto'
import { router } from 'expo-router'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Button, FormErrors, Loading, Text, TextField } from '../../components/ui'
import { api } from '../../lib/api'
import { colors, radius, space } from '../../theme'
import { matchSavedAddress, useAddresses } from '../account/addresses'
import { LoginPrompt } from '../account/LoginPrompt'
import { useProfile } from '../account/profile'
import { useSession } from '../account/session'
import { useCart } from '../cart/CartProvider'
import { discountLabel, useQuote } from '../cart/quote'
import { type Setup, useOrderSetup } from '../stores/OrderSetup'
import { useStores } from '../stores/queries'
import { CouponBox, PointsBox, StampCardsBox } from './Rewards'

type PaymentMethod = components['schemas']['PaymentMethodEnum']

/** Which payment methods each way of ordering offers (same rule as the backend). */
const PAYMENT_METHODS: Record<Setup['fulfilment'], PaymentMethod[]> = {
  delivery: ['cash', 'card_on_delivery'],
  pickup: ['pay_at_store'],
}

export function CheckoutScreen() {
  const { t } = useTranslation()
  const { session } = useSession()
  const { setup } = useOrderSetup()
  const profile = useProfile()
  const addresses = useAddresses()

  if (session.status === 'anonymous') {
    return (
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: space.lg, gap: space.md }}
      >
        <Text>{t('mobile.loginToCheckout')}</Text>
        <LoginPrompt />
      </ScrollView>
    )
  }
  if (!setup || session.status === 'loading' || profile.isPending || addresses.isPending)
    return <Loading />
  // A new key when the customer changes how/where they order starts the form again.
  return (
    <CheckoutForm
      key={`${setup.storeSlug}|${setup.fulfilment}|${setup.address?.label}`}
      setup={setup}
    />
  )
}

function CheckoutForm({ setup }: { setup: Setup }) {
  const { t, i18n } = useTranslation()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const { cart, dispatch } = useCart()
  const profile = useProfile().data
  const addresses = useAddresses().data
  const store = useStores().data?.find((s) => s.slug === setup.storeSlug)

  const { fulfilment, storeSlug } = setup
  const address = fulfilment === 'delivery' ? setup.address : null
  const savedAddress = matchSavedAddress(addresses, address)
  const lines = cart.storeSlug === storeSlug ? cart.lines : []

  const [couponCode, setCouponCode] = useState('')
  const [usePoints, setUsePoints] = useState(false)
  const [savedCards, setSavedCards] = useState<number[]>([]) // full cards kept for later
  const quote = useQuote(storeSlug, fulfilment, lines, {
    couponCode,
    usePoints,
    saveStampCards: savedCards,
  })
  // Sent only once the server accepted it, so a bad code never blocks the order.
  const couponApplied = quote.data?.discounts.some((d) => d.source === 'coupon') ?? false

  // Made once per visit: sending the same key twice returns the same order.
  const [idempotencyKey] = useState(randomUUID)
  const [contact, setContact] = useState({
    name: profile ? `${profile.first_name} ${profile.last_name}`.trim() : '',
    phone: profile?.phone ?? '',
  })
  const [details, setDetails] = useState({
    floor: savedAddress?.floor ?? '',
    doorbell_name: savedAddress?.doorbell_name ?? '',
    notes: savedAddress?.notes ?? '',
  })
  const methods = PAYMENT_METHODS[fulfilment]
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(methods[0]!)
  const [notes, setNotes] = useState('')
  const offerToSave = fulfilment === 'delivery' && address !== null && !savedAddress
  const [saveAddress, setSaveAddress] = useState(true)
  const [errors, setErrors] = useState<FieldError[]>([])
  const [checkoutError, setCheckoutError] = useState<CheckoutError | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const money = (price: string) => formatPrice(toCents(price), cart.currency, i18n.language)

  async function placeOrder() {
    setSubmitting(true)
    setErrors([])
    setCheckoutError(null)
    try {
      const order = unwrap(
        await api.POST('/api/v1/orders/', {
          body: {
            idempotency_key: idempotencyKey,
            store: storeSlug,
            fulfilment,
            payment_method: paymentMethod,
            customer: { name: contact.name, phone: contact.phone },
            delivery_address: address
              ? {
                  street: address.street,
                  street_number: address.streetNumber,
                  city: address.city,
                  postal_code: address.postalCode,
                  latitude: address.latitude,
                  longitude: address.longitude,
                  ...details,
                }
              : null,
            notes,
            save_address: offerToSave && saveAddress,
            coupon_code: couponApplied ? couponCode : '',
            use_points: quote.data?.points?.using ?? false,
            save_stamp_cards: savedCards,
            lines: lines.map((line) => ({
              product_id: line.productId,
              quantity: line.quantity,
              choices: line.choices,
              notes: line.notes ?? '',
            })),
          },
        }),
      )
      dispatch({ type: 'clear' })
      void queryClient.invalidateQueries({ queryKey: ['addresses'] })
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] })
      // The order's status takes checkout's place in the sheet.
      router.replace(`/cart/placed/${order.public_id}`)
    } catch (error) {
      if (error instanceof ApiError && error.status === 429) {
        setCheckoutError({
          code: 'too_many_orders',
          detail: t('checkout.tooManyOrders'),
          problems: [],
          lines: [],
        })
      } else if (error instanceof ApiError && isCheckoutError(error.body)) {
        setCheckoutError(error.body)
        void queryClient.invalidateQueries({ queryKey: ['quote'] }) // show what changed
      } else {
        setErrors(fieldErrors(error, t('app.error')))
      }
    } finally {
      setSubmitting(false)
    }
  }

  const FIELDS = [
    'customer.name',
    'customer.phone',
    'delivery_address.floor',
    'delivery_address.doorbell_name',
    'delivery_address.notes',
  ]
  const general = errors.filter((e) => !e.param || !FIELDS.includes(e.param)).map((e) => e.message)
  const data = quote.data

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: space.lg, gap: space.lg }}
      >
        <FormErrors messages={general} />
        {checkoutError && (
          <View
            accessibilityRole="alert"
            style={{ backgroundColor: colors.red50, borderRadius: radius.md, padding: space.md }}
          >
            <Text weight="semibold" style={{ color: colors.red700 }}>
              {checkoutError.detail}
            </Text>
            {checkoutError.lines.map((line) => (
              <Text key={line.index} size={14} style={{ color: colors.red700 }}>
                {line.message}
              </Text>
            ))}
          </View>
        )}

        <Card title={t('checkout.contact')}>
          <TextField
            label={t('checkout.name')}
            value={contact.name}
            onChangeText={(name) => setContact({ ...contact, name })}
            error={errorFor(errors, 'customer.name')}
            autoComplete="name"
            textContentType="name"
          />
          <TextField
            label={t('account.phone')}
            value={contact.phone}
            onChangeText={(phone) => setContact({ ...contact, phone })}
            error={errorFor(errors, 'customer.phone')}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
          />
          <Text size={14} muted>
            {t('account.email')}: {profile?.email}
          </Text>
        </Card>

        <Card title={fulfilment === 'delivery' ? t('checkout.delivery') : t('checkout.pickup')}>
          {fulfilment === 'delivery' && address ? (
            <>
              <Text weight="semibold" style={{ marginBottom: space.md }}>
                {address.label}
              </Text>
              <TextField
                label={t('account.floor')}
                value={details.floor}
                onChangeText={(floor) => setDetails({ ...details, floor })}
                error={errorFor(errors, 'delivery_address.floor')}
              />
              <TextField
                label={t('account.doorbell')}
                value={details.doorbell_name}
                onChangeText={(doorbell_name) => setDetails({ ...details, doorbell_name })}
                error={errorFor(errors, 'delivery_address.doorbell_name')}
              />
              <TextField
                label={t('account.courierNotes')}
                value={details.notes}
                onChangeText={(value) => setDetails({ ...details, notes: value })}
                error={errorFor(errors, 'delivery_address.notes')}
              />
              {offerToSave && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                  <Switch
                    value={saveAddress}
                    onValueChange={setSaveAddress}
                    trackColor={{ true: colors.brand700 }}
                    accessibilityLabel={t('checkout.saveAddress')}
                  />
                  <Text style={{ flex: 1 }}>{t('checkout.saveAddress')}</Text>
                </View>
              )}
            </>
          ) : (
            <Text>
              {t('checkout.pickupFrom', { store: store ? `${store.name}, ${store.address}` : '' })}
            </Text>
          )}
        </Card>

        <Card title={t('checkout.payment')}>
          <View accessibilityRole="radiogroup" style={{ gap: space.sm }}>
            {methods.map((method) => {
              const selected = paymentMethod === method
              return (
                <Pressable
                  key={method}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => setPaymentMethod(method)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space.md,
                    padding: space.md,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: selected ? colors.brand700 : colors.stone200,
                    backgroundColor: selected ? colors.brand50 : colors.white,
                  }}
                >
                  <View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      borderWidth: 2,
                      borderColor: selected ? colors.brand700 : colors.stone300,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {selected && (
                      <View
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 5,
                          backgroundColor: colors.brand700,
                        }}
                      />
                    )}
                  </View>
                  <Text style={{ flex: 1 }}>{t(`checkout.paymentMethods.${method}`)}</Text>
                </Pressable>
              )
            })}
          </View>
        </Card>

        <Card title={t('checkout.notes')}>
          <TextField
            label={t('checkout.notes')}
            value={notes}
            onChangeText={setNotes}
            placeholder={t('checkout.notesPlaceholder')}
            multiline
            maxLength={500}
            style={{ minHeight: 80, textAlignVertical: 'top', paddingTop: space.md }}
          />
        </Card>

        <Card title={t('cart.title')}>
          {lines.map((line, index) => {
            const quoted = data?.lines[index]
            return (
              <View
                key={line.key}
                style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}
              >
                <View style={{ flex: 1 }}>
                  <Text>
                    {line.quantity} × {line.name}
                  </Text>
                  {!!line.summary && (
                    <Text size={13} muted>
                      {line.summary}
                    </Text>
                  )}
                  {!!line.notes && (
                    <Text size={13} style={{ color: colors.stone600, fontStyle: 'italic' }}>
                      «{line.notes}»
                    </Text>
                  )}
                  {quoted?.error_message && (
                    <Text size={13} style={{ color: colors.amber800 }}>
                      {quoted.error_message}
                    </Text>
                  )}
                </View>
                {quoted?.total && <Text>{money(quoted.total)}</Text>}
              </View>
            )
          })}
          {data && (
            <View
              style={{
                gap: space.xs,
                borderTopWidth: 1,
                borderTopColor: colors.stone100,
                paddingTop: space.md,
              }}
            >
              <Row label={t('cart.subtotal')} value={money(data.subtotal)} />
              {data.discounts.map((discount) => (
                <Row
                  key={`${discount.source}-${discount.description}`}
                  label={discountLabel(t, discount)}
                  value={`−${money(discount.amount)}`}
                  highlight
                />
              ))}
              {fulfilment === 'delivery' && (
                <Row label={t('cart.deliveryFee')} value={money(data.delivery_fee)} />
              )}
              <Row label={t('cart.total')} value={money(data.total)} strong />
              {toCents(data.amount_to_minimum) > 0 && (
                <Text size={14} style={{ color: colors.amber800 }}>
                  {t('cart.toMinimum', {
                    amount: money(data.amount_to_minimum),
                    minimum: money(data.min_order_for_delivery),
                  })}
                </Text>
              )}
              {data.problems.includes('store_not_open') && (
                <Text size={14} weight="semibold" style={{ color: colors.red700 }}>
                  {t('cart.storeNotOpen')}
                </Text>
              )}
              {data.problems.includes('fulfilment_unavailable') && (
                <Text size={14} style={{ color: colors.amber800 }}>
                  {fulfilment === 'delivery'
                    ? t('cart.deliveryUnavailable')
                    : t('cart.pickupUnavailable')}
                </Text>
              )}
            </View>
          )}
          <CouponBox code={couponCode} onCode={setCouponCode} quote={data} money={money} />
          {data && data.stamp_cards.length > 0 && (
            <StampCardsBox
              cards={data.stamp_cards}
              saved={savedCards}
              onSave={setSavedCards}
              money={money}
            />
          )}
          {data?.points && (
            <PointsBox
              points={data.points}
              usePoints={usePoints}
              onUsePoints={setUsePoints}
              money={money}
            />
          )}
        </Card>
      </ScrollView>
      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: colors.stone200,
          backgroundColor: colors.white,
          padding: space.lg,
          paddingBottom: Math.max(insets.bottom, space.lg),
        }}
      >
        <Button
          title={
            !data
              ? t('app.loading')
              : toCents(data.amount_to_minimum) > 0
                ? t('cart.belowMinimum', {
                    amount: money(data.amount_to_minimum),
                    minimum: money(data.min_order_for_delivery),
                  })
                : t('checkout.placeOrder', { total: money(data.total) })
          }
          pending={submitting}
          disabled={
            !data?.can_checkout ||
            quote.isFetching ||
            lines.length === 0 ||
            (fulfilment === 'delivery' && !address)
          }
          onPress={() => void placeOrder()}
        />
      </View>
    </KeyboardAvoidingView>
  )
}

function isCheckoutError(body: unknown): body is CheckoutError {
  return typeof body === 'object' && body !== null && 'code' in body && 'detail' in body
}

function Card({ title, children }: { title: string; children: ReactNode }) {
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
      <Text weight="bold" size={18} accessibilityRole="header" style={{ marginBottom: space.xs }}>
        {title}
      </Text>
      {children}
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
