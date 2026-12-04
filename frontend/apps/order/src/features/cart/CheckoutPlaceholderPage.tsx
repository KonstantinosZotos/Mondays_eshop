import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

/** Checkout arrives in step 7 (login or guest details, address, payment). */
export function CheckoutPlaceholderPage() {
  const { t } = useTranslation()
  const { storeSlug = '' } = useParams()
  return (
    <main className="mx-auto max-w-lg px-4 py-16 text-center">
      <h1 className="text-2xl font-bold">{t('cart.checkout')}</h1>
      <p className="mt-2 text-stone-600">{t('cart.checkoutSoon')}</p>
      <Link
        to={`/${storeSlug}`}
        className="mt-6 inline-block font-semibold text-brand-700 underline"
      >
        {t('cart.backToMenu')}
      </Link>
    </main>
  )
}
