import type { MenuProduct } from '@mondays/api'
import { useTranslation } from 'react-i18next'

import icon from '../../assets/icon.png'
import { formatPrice, toCents } from '../../lib/money'

interface Props {
  product: MenuProduct
  currency: string
  onOpen: () => void
}

/** One product in the menu. Out-of-stock products are greyed out and can't be opened. */
export function ProductCard({ product, currency, onOpen }: Props) {
  const { t, i18n } = useTranslation()
  const available = product.is_available

  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!available}
      className="flex h-full w-full gap-4 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-stone-200 transition enabled:hover:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-55"
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="font-semibold">{product.name}</h3>
        {product.description && (
          <p className="mt-1 line-clamp-2 text-sm text-stone-600">{product.description}</p>
        )}
        <p className="mt-auto pt-2 font-semibold">
          {formatPrice(toCents(product.price), currency, i18n.language)}
          {!available && (
            <span className="ml-2 rounded-full bg-stone-200 px-2 py-0.5 text-xs font-semibold text-stone-700">
              {t('menu.unavailable')}
            </span>
          )}
        </p>
      </div>
      <ProductImage src={product.image} />
    </button>
  )
}

export function ProductImage({
  src,
  className = 'size-24',
}: {
  src: string | null
  className?: string
}) {
  if (src) {
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        className={`${className} shrink-0 rounded-xl object-cover`}
      />
    )
  }
  // No photo yet: a soft placeholder with the Mondays cup.
  return (
    <div className={`${className} grid shrink-0 place-items-center rounded-xl bg-brand-50`}>
      <img src={icon} alt="" className="w-1/2 opacity-40" />
    </div>
  )
}
