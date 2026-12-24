/**
 * Checkout: contact details, delivery details, payment and notes, then
 * "Place order". The server prices the order again and checks everything;
 * this page shows the server's totals (the cart quote) and its answer.
 */
import { ApiError, type CheckoutError, type Profile, type Store, unwrap } from '@mondays/api'
import { useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate, useParams } from 'react-router'

import { FormErrors, PrimaryButton, TextField } from '../../components/forms'
import { ErrorState, LoadingState } from '../../components/states'
import { api } from '../../lib/api'
import { trackBeginCheckout, trackPurchase } from '../../lib/consent'
import type { FieldError } from '../../lib/auth'
import { errorFor, fieldErrors, randomId } from '@mondays/web'
import { formatPrice, toCents } from '@mondays/web'
import {
  matchSavedAddress,
  useAddresses,
  useIsLoggedIn,
  useProfile,
  useSession,
} from '../account/session'
import { useCart } from '../cart/cartStore'
import { useRecentOrderIds } from '../orders/recentOrders'
import { useOrderSetup } from '../stores/orderSetup'
import { useStore } from '../stores/queries'
import { SetupBar } from '../stores/SetupBar'
import { useCheckoutQuote, useCouponCode } from './coupon'
import { Turnstile, type TurnstileHandle, TURNSTILE_SITE_KEY } from './Turnstile'
import { CouponField } from './CouponField'
import { discountLabel } from '../loyalty/discountLabel'
import { PointsBox } from '../loyalty/PointsBox'
import { StampCardsBox } from '../loyalty/StampCardsBox'
import { PAYMENT_METHODS, type PaymentMethod } from './payment'

export function CheckoutPage() {
  const { storeSlug = '' } = useParams()
  const session = useSession()
  const profile = useProfile()
  const addresses = useAddresses()
  const store = useStore(storeSlug)
  const cart = useCart()
  const setup = useOrderSetup()
  const loggedIn = session.data?.type === 'authenticated'
  // Set when the order is placed: the cart is emptied right away, but the move
  // to the order page happens a moment later (React Router navigates as a
  // low-priority update), so don't treat the empty cart as "nothing to order".
  const [placed, setPlaced] = useState(false)
  const hasCart = cart.storeSlug === storeSlug && cart.lines.length > 0

  // Once per visit to the page, for Analytics (only sent with the visitor's consent).
  const checkoutTracked = useRef(false)
  useEffect(() => {
    if (checkoutTracked.current || !hasCart) return
    checkoutTracked.current = true
    trackBeginCheckout(cart.lines, cart.currency, storeSlug)
  }, [hasCart, cart.lines, cart.currency, storeSlug])

  if (!placed && !hasCart) {
    return <Navigate to={`/${storeSlug}`} replace />
  }
  if (
    session.isPending ||
    store.isPending ||
    (loggedIn && (profile.isPending || addresses.isPending))
  ) {
    return <LoadingState />
  }
  if (store.isError) return <ErrorState onRetry={() => void store.refetch()} />

  // The form starts from the profile and the saved address. A new key when the
  // customer changes how/where they order starts it again from the new address.
  const formKey = `${setup.storeSlug}|${setup.fulfilment}|${setup.address?.label}`
  return (
    <CheckoutForm
      key={formKey}
      store={store.data}
      profile={loggedIn ? profile.data : undefined}
      onPlaced={() => setPlaced(true)}
    />
  )
}

interface Props {
  store: Store
  profile?: Profile
  onPlaced: () => void
}

function CheckoutForm({ store, profile, onPlaced }: Props) {
  const storeSlug = store.slug
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const loggedIn = useIsLoggedIn()
  const setup = useOrderSetup()
  const cart = useCart()
  const rememberOrder = useRecentOrderIds((state) => state.remember)
  const addresses = useAddresses()

  const chosenHere = setup.storeSlug === storeSlug && setup.fulfilment !== null
  const fulfilment = chosenHere ? setup.fulfilment! : 'pickup'
  const address = fulfilment === 'delivery' ? setup.address : null
  // Recognised even when typed again in the search: its floor and doorbell fill in.
  const savedAddress = matchSavedAddress(addresses.data, address)
  const coupon = useCouponCode()
  const [usePoints, setUsePoints] = useState(false)
  const [savedCards, setSavedCards] = useState<number[]>([]) // full cards kept for later
  const quote = useCheckoutQuote(
    storeSlug,
    fulfilment,
    cart.lines,
    coupon.code,
    usePoints,
    savedCards,
  )
  // Sent only once the server has accepted it, so a bad code never blocks the order.
  const couponApplied = quote.data?.discounts.some((d) => d.source === 'coupon') ?? false

  // Created once per visit: sending the same key twice returns the same order.
  const [idempotencyKey] = useState(randomId)
  const [contact, setContact] = useState({
    name: profile ? `${profile.first_name} ${profile.last_name}`.trim() : '',
    email: '',
    phone: profile?.phone ?? '',
  })
  const [details, setDetails] = useState({
    floor: savedAddress?.floor ?? '',
    doorbell_name: savedAddress?.doorbell_name ?? '',
    notes: savedAddress?.notes ?? '',
  })
  const methods = PAYMENT_METHODS[fulfilment]
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(methods[0])
  const [notes, setNotes] = useState('')
  // Logged-in customers with a new delivery address: save it to their account?
  const offerToSave = loggedIn && fulfilment === 'delivery' && address !== null && !savedAddress
  const [saveAddress, setSaveAddress] = useState(true)
  const [errors, setErrors] = useState<FieldError[]>([])
  const [checkoutError, setCheckoutError] = useState<CheckoutError | null>(null)
  const [submitting, setSubmitting] = useState(false)
  // Bot protection: Cloudflare's token, and a hidden field only bots fill in.
  const turnstile = useRef<TurnstileHandle>(null)
  const [turnstileToken, setTurnstileToken] = useState('')
  const [website, setWebsite] = useState('')
  const money = (price: string) => formatPrice(toCents(price), cart.currency, i18n.language)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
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
            customer: {
              name: contact.name,
              phone: contact.phone,
              ...(loggedIn ? {} : { email: contact.email }),
            },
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
            coupon_code: couponApplied ? coupon.code : '',
            use_points: quote.data?.points?.using ?? false,
            save_stamp_cards: savedCards,
            turnstile_token: turnstileToken,
            website,
            lines: cart.lines.map((line) => ({
              product_id: line.productId,
              quantity: line.quantity,
              choices: line.choices,
              notes: line.notes ?? '',
            })),
          },
        }),
      )
      onPlaced()
      trackPurchase(order)
      rememberOrder(order.public_id) // for the "your order" bubble
      if (couponApplied) coupon.clear()
      cart.clear()
      void navigate(`/order/${order.public_id}`, { replace: true })
    } catch (error) {
      turnstile.current?.reset() // each token works once: get a new one for the next try
      if (error instanceof ApiError && error.status === 429) {
        setCheckoutError({
          code: 'too_many_orders',
          detail: t('checkout.tooManyOrders'),
          problems: [],
          lines: [],
        })
      } else if (error instanceof ApiError && isCheckoutError(error.body)) {
        setCheckoutError(error.body)
        void queryClient.invalidateQueries({ queryKey: ['cart-quote'] }) // show what changed
      } else {
        setErrors(fieldErrors(error, t('app.error')))
      }
    } finally {
      setSubmitting(false)
    }
  }

  const contactField = (name: keyof typeof contact) => ({
    value: contact[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setContact({ ...contact, [name]: e.target.value }),
    error: errorFor(errors, `customer.${name}`),
  })
  const detailField = (name: keyof typeof details) => ({
    value: details[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setDetails({ ...details, [name]: e.target.value }),
    error: errorFor(errors, `delivery_address.${name}`),
  })

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <Link to={`/${storeSlug}`} className="text-sm font-semibold text-brand-700 underline">
        ← {t('cart.backToMenu')}
      </Link>
      <h1 className="mt-2 mb-5 text-2xl font-bold">{t('checkout.title')}</h1>

      <form onSubmit={onSubmit} noValidate className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        {/* The honeypot: off-screen, so people never see or fill it; bots do. */}
        <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
          <label>
            Website
            <input
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </label>
        </div>
        <div className="space-y-6">
          <FormErrors
            errors={errors}
            fields={[
              'customer.name',
              'customer.email',
              'customer.phone',
              'delivery_address.floor',
              'delivery_address.doorbell_name',
              'delivery_address.notes',
            ]}
          />
          {checkoutError && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200"
            >
              <p className="font-semibold">{checkoutError.detail}</p>
              {checkoutError.lines.map((line) => (
                <p key={line.index}>{line.message}</p>
              ))}
            </div>
          )}

          <Card title={t('checkout.contact')}>
            {!loggedIn && (
              <p className="mb-4 text-sm text-stone-600">
                {t('checkout.guestHint')}{' '}
                <Link
                  to={`/account/login?next=${encodeURIComponent(`/${storeSlug}/checkout`)}`}
                  className="font-semibold text-brand-700 underline"
                >
                  {t('account.login')}
                </Link>
              </p>
            )}
            <div className="space-y-4">
              <TextField
                label={t('checkout.name')}
                autoComplete="name"
                required
                {...contactField('name')}
              />
              {loggedIn ? (
                <p className="text-sm text-stone-600">
                  {t('account.email')}: <strong>{profile?.email}</strong>
                </p>
              ) : (
                <TextField
                  label={t('account.email')}
                  type="email"
                  autoComplete="email"
                  required
                  hint={t('checkout.emailHint')}
                  {...contactField('email')}
                />
              )}
              <TextField
                label={t('account.phone')}
                type="tel"
                autoComplete="tel"
                required
                {...contactField('phone')}
              />
            </div>
          </Card>

          <Card title={fulfilment === 'delivery' ? t('checkout.delivery') : t('checkout.pickup')}>
            <div className="mb-4">
              <SetupBar store={store} />
            </div>
            {fulfilment === 'delivery' && address ? (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label={t('account.floor')} required {...detailField('floor')} />
                  <TextField
                    label={t('account.doorbell')}
                    required
                    {...detailField('doorbell_name')}
                  />
                </div>
                <TextField label={t('account.courierNotes')} {...detailField('notes')} />
                {offerToSave && (
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={saveAddress}
                      onChange={(e) => setSaveAddress(e.target.checked)}
                      className="size-4"
                    />
                    {t('checkout.saveAddress')}
                  </label>
                )}
              </div>
            ) : (
              <p className="text-sm text-stone-700">
                {t('checkout.pickupFrom', { store: `${store.name}, ${store.address}` })}
              </p>
            )}
          </Card>

          <Card title={t('checkout.payment')}>
            <fieldset className="space-y-2">
              <legend className="sr-only">{t('checkout.payment')}</legend>
              {methods.map((method) => (
                <label
                  key={method}
                  className="flex cursor-pointer items-center gap-3 rounded-xl p-3 ring-1 ring-stone-200 has-checked:ring-2 has-checked:ring-brand-600"
                >
                  <input
                    type="radio"
                    name="payment"
                    value={method}
                    checked={paymentMethod === method}
                    onChange={() => setPaymentMethod(method)}
                    className="size-5"
                  />
                  {t(`checkout.paymentMethods.${method}`)}
                </label>
              ))}
            </fieldset>
          </Card>

          <Card title={t('checkout.notes')}>
            <label htmlFor="order-notes" className="sr-only">
              {t('checkout.notes')}
            </label>
            <textarea
              id="order-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder={t('checkout.notesPlaceholder')}
              className="w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-200"
            />
          </Card>
        </div>

        <aside className="lg:sticky lg:top-4 lg:self-start">
          <Card title={t('cart.title')}>
            <ul className="divide-y divide-stone-100 text-sm">
              {cart.lines.map((line, index) => {
                const quoted = quote.data?.lines[index]
                return (
                  <li key={line.key} className="flex justify-between gap-3 py-2">
                    <span>
                      <span className="font-semibold">
                        {line.quantity} × {line.name}
                      </span>
                      {line.summary && <span className="block text-stone-500">{line.summary}</span>}
                      {line.notes && (
                        <span className="block wrap-anywhere text-stone-600 italic">
                          «{line.notes}»
                        </span>
                      )}
                      {quoted?.error_message && (
                        <span className="block text-red-700">{quoted.error_message}</span>
                      )}
                    </span>
                    {quoted?.total && <span>{money(quoted.total)}</span>}
                  </li>
                )
              })}
            </ul>
            {quote.data && (
              <div className="mt-3 space-y-1 border-t border-stone-100 pt-3 text-sm">
                <Row label={t('cart.subtotal')} value={money(quote.data.subtotal)} />
                {quote.data.discounts.map((discount) => (
                  <Row
                    key={`${discount.source}-${discount.description}`}
                    label={discountLabel(t, discount)}
                    value={`−${money(discount.amount)}`}
                    highlight
                  />
                ))}
                {fulfilment === 'delivery' && (
                  <Row label={t('cart.deliveryFee')} value={money(quote.data.delivery_fee)} />
                )}
                <Row label={t('cart.total')} value={money(quote.data.total)} strong />
                {toCents(quote.data.amount_to_minimum) > 0 && (
                  <p className="pt-1 text-amber-800">
                    {t('cart.toMinimum', {
                      amount: money(quote.data.amount_to_minimum),
                      minimum: money(quote.data.min_order_for_delivery),
                    })}
                  </p>
                )}
                {quote.data.problems.includes('store_not_open') && (
                  <p className="pt-1 font-semibold text-red-700">{t('cart.storeNotOpen')}</p>
                )}
                {quote.data.problems.includes('fulfilment_unavailable') && (
                  <p className="pt-1 text-amber-800">
                    {fulfilment === 'delivery'
                      ? t('cart.deliveryUnavailable')
                      : t('cart.pickupUnavailable')}
                  </p>
                )}
              </div>
            )}
            <div className="mt-4">
              <CouponField quote={quote.data} money={money} />
            </div>
            {quote.data && quote.data.stamp_cards.length > 0 && (
              <div className="mt-3">
                <StampCardsBox
                  cards={quote.data.stamp_cards}
                  saved={savedCards}
                  onSave={setSavedCards}
                  money={money}
                />
              </div>
            )}
            {quote.data?.points && (
              <div className="mt-3">
                <PointsBox
                  points={quote.data.points}
                  usePoints={usePoints}
                  onUsePoints={setUsePoints}
                  money={money}
                  loginNext={`/${storeSlug}/checkout`}
                />
              </div>
            )}
            <Turnstile ref={turnstile} onToken={setTurnstileToken} language={i18n.language} />
            <div className="mt-4">
              <PrimaryButton
                pending={submitting}
                disabled={
                  !quote.data?.can_checkout ||
                  (fulfilment === 'delivery' && !address) ||
                  (Boolean(TURNSTILE_SITE_KEY) && !turnstileToken) // the check hasn't finished
                }
              >
                {!quote.data
                  ? t('app.loading')
                  : toCents(quote.data.amount_to_minimum) > 0
                    ? t('cart.belowMinimum', {
                        amount: money(quote.data.amount_to_minimum),
                        minimum: money(quote.data.min_order_for_delivery),
                      })
                    : t('checkout.placeOrder', { total: money(quote.data.total) })}
              </PrimaryButton>
            </div>
          </Card>
        </aside>
      </form>
    </main>
  )
}

function isCheckoutError(body: unknown): body is CheckoutError {
  return typeof body === 'object' && body !== null && 'code' in body && 'detail' in body
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section
      aria-label={title}
      className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200"
    >
      <h2 className="mb-4 text-lg font-bold">{title}</h2>
      {children}
    </section>
  )
}

function Row(props: { label: string; value: string; strong?: boolean; highlight?: boolean }) {
  const { label, value, strong, highlight } = props
  return (
    <div
      className={`flex justify-between ${strong ? 'text-base font-bold' : ''} ${highlight ? 'text-brand-700' : ''}`}
    >
      <span>{label}</span>
      <span>{value}</span>
    </div>
  )
}
