/**
 * The popup where the customer chooses a product's options and quantity.
 *
 * Radix UI's Dialog provides the accessibility details: focus moves into the
 * popup and back, Escape closes it, and screen readers announce its title.
 * On phones it opens as a sheet from the bottom, on larger screens centred.
 */
import type { MenuProduct } from '@mondays/api'
import type { TFunction } from 'i18next'
import { Dialog } from 'radix-ui'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatPrice, LINE_NOTES_MAX_LENGTH, toCents } from '@mondays/web'
import { trackAddToCart } from '../../lib/consent'
import { MAX_QUANTITY, useCart } from '../cart/cartStore'
import { ProductImage } from './ProductCard'
import {
  type Choice,
  type Choices,
  describeChoices,
  type GroupLike,
  initialChoices,
  missingGroups,
  unavailableChoices,
  toApiChoices,
  toggleOption,
  unitPrice,
} from '@mondays/web'

interface Props {
  product: MenuProduct | null
  storeSlug: string
  currency: string
  canOrder: boolean
  onClose: () => void
}

export function ProductDialog({ product, onClose, ...rest }: Props) {
  return (
    <Dialog.Root open={product !== null} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-40 flex max-h-[92dvh] flex-col rounded-t-3xl bg-white shadow-xl focus:outline-none sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl"
        >
          {/* A new key for each product resets the choices when another one opens. */}
          {product && (
            <ProductForm key={product.id} product={product} onClose={onClose} {...rest} />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function ProductForm({
  product,
  storeSlug,
  currency,
  canOrder,
  onClose,
}: Omit<Props, 'product'> & { product: MenuProduct }) {
  const { t, i18n } = useTranslation()
  const addLine = useCart((state) => state.addLine)
  const [choices, setChoices] = useState<Choices>(() => initialChoices(product.modifier_groups))
  const [quantity, setQuantity] = useState(1)
  const [notes, setNotes] = useState('')

  const groups = product.modifier_groups
  const missing = missingGroups(groups, choices)
  // The menu refreshes while the popup is open: the product or a chosen option
  // may run out meanwhile.
  const gone = unavailableChoices(groups, choices)
  const soldOut = !product.is_available
  const price = unitPrice(product, choices)
  const money = (cents: number) => formatPrice(cents, currency, i18n.language)

  function addToCart() {
    const line = {
      productId: product.id,
      name: product.name,
      summary: describeChoices(groups, choices),
      choices: toApiChoices(groups, choices),
      unitPrice: price,
      quantity,
      notes: notes.trim(),
    }
    addLine(storeSlug, currency, line)
    trackAddToCart(line, currency)
    onClose()
  }

  return (
    <>
      <div className="flex items-start gap-4 border-b border-stone-100 p-5">
        <ProductImage src={product.image} className="size-20" />
        <div className="min-w-0 flex-1">
          <Dialog.Title className="text-lg font-bold">{product.name}</Dialog.Title>
          {product.description && (
            <p className="mt-1 text-sm text-stone-600">{product.description}</p>
          )}
          <p className="mt-1 font-semibold">{money(toCents(product.price))}</p>
        </div>
        <Dialog.Close
          aria-label={t('menu.close')}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-stone-100 text-xl text-stone-600 hover:bg-stone-200"
        >
          ×
        </Dialog.Close>
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto p-5">
        {groups.map((group) => (
          <GroupPicker
            key={group.id}
            group={group}
            chosen={choices[group.id] ?? []}
            onChange={(chosen) => setChoices({ ...choices, [group.id]: chosen })}
            isMissing={missing.includes(group)}
            money={money}
          />
        ))}
        {canOrder && <NotesField value={notes} onChange={setNotes} />}
      </div>

      <div className="space-y-2 border-t border-stone-100 p-4">
        {canOrder && soldOut && (
          <p role="alert" className="text-center text-sm font-semibold text-red-700">
            {t('menu.soldOutNow')}
          </p>
        )}
        {canOrder && !soldOut && gone.length > 0 && (
          <p role="alert" className="text-center text-sm text-red-700">
            {t('menu.optionsGone', { options: gone.map((o) => o.name).join(', ') })}
          </p>
        )}
        {canOrder && missing.length > 0 && (
          <p className="text-center text-sm text-amber-800">
            {t('menu.missing', { groups: missing.map((g) => g.name).join(', ') })}
          </p>
        )}
        <div className="flex items-center gap-3">
          <QuantityStepper value={quantity} onChange={setQuantity} />
          <button
            type="button"
            onClick={addToCart}
            disabled={!canOrder || soldOut || gone.length > 0 || missing.length > 0}
            className="flex-1 rounded-full bg-brand-700 px-5 py-3 font-semibold text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
          >
            {canOrder
              ? t('menu.addToCart', { price: money(price * quantity) })
              : t('menu.storeClosed')}
          </button>
        </div>
      </div>
    </>
  )
}

/** The customer's note for this product, e.g. "no ice". */
function NotesField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <div>
      <div className="mb-2 flex w-full items-center justify-between gap-2">
        <label htmlFor={id} className="text-base font-bold">
          {t('menu.notes')}
        </label>
        <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-600">
          {t('menu.optional')}
        </span>
      </div>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={LINE_NOTES_MAX_LENGTH}
        rows={2}
        placeholder={t('menu.notesPlaceholder')}
        className="w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-200"
      />
    </div>
  )
}

interface GroupPickerProps {
  group: GroupLike
  chosen: Choice[]
  onChange: (chosen: Choice[]) => void
  isMissing: boolean
  money: (cents: number) => string
  nested?: boolean
}

/** One modifier group: radio buttons for "pick one", checkboxes otherwise. */
function GroupPicker({ group, chosen, onChange, isMissing, money, nested }: GroupPickerProps) {
  const { t } = useTranslation()
  const inputName = useId() // unique even if the same group appears twice on screen
  const isRadio = group.max_choices === 1
  const required = group.min_choices > 0

  return (
    <fieldset className={nested ? 'mt-2 ml-7 border-l-2 border-brand-100 pl-4' : ''}>
      <legend className="flex w-full items-center justify-between gap-2">
        <span className={nested ? 'font-semibold' : 'text-base font-bold'}>{group.name}</span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            !required
              ? 'bg-stone-100 text-stone-600'
              : isMissing
                ? 'bg-amber-100 text-amber-900'
                : 'bg-brand-100 text-brand-800'
          }`}
        >
          {required ? t('menu.required') : t('menu.optional')}
        </span>
      </legend>
      <p className="mb-2 text-sm text-stone-500 empty:hidden">{choiceRule(group, t)}</p>

      <ul className="divide-y divide-stone-100">
        {group.modifiers.map((option) => {
          const choice = chosen.find((c) => c.modifierId === option.id)
          const checked = choice !== undefined
          const full = !isRadio && !checked && chosen.length >= group.max_choices
          const disabled = !option.is_available || full

          return (
            <li key={option.id} className="py-1">
              <label
                className={`flex items-center gap-3 py-2 ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
              >
                <input
                  type={isRadio ? 'radio' : 'checkbox'}
                  name={inputName}
                  checked={checked}
                  disabled={disabled}
                  onChange={() => onChange(toggleOption(chosen, group, option))}
                  // A radio button that is already chosen fires no change event;
                  // clicking it again clears an optional group.
                  onClick={() => isRadio && checked && !required && onChange([])}
                  className="size-5"
                />
                <span className="flex-1">{option.name}</span>
                {!option.is_available ? (
                  <span className="text-xs font-semibold text-stone-500">
                    {t('menu.outOfStock')}
                  </span>
                ) : (
                  toCents(option.price) > 0 && (
                    <span className="text-sm text-stone-600">+{money(toCents(option.price))}</span>
                  )
                )}
              </label>

              {/* Nested groups appear once their option is chosen (Syrup -> Flavour). */}
              {choice &&
                option.groups?.map((nestedGroup) => (
                  <GroupPicker
                    key={nestedGroup.id}
                    group={nestedGroup}
                    nested
                    chosen={choice.children[nestedGroup.id] ?? []}
                    onChange={(nestedChosen) =>
                      onChange(
                        chosen.map((c) =>
                          c === choice
                            ? { ...c, children: { ...c.children, [nestedGroup.id]: nestedChosen } }
                            : c,
                        ),
                      )
                    }
                    isMissing={
                      (choice.children[nestedGroup.id] ?? []).length < nestedGroup.min_choices
                    }
                    money={money}
                  />
                ))}
            </li>
          )
        })}
      </ul>
    </fieldset>
  )
}

/** "Choose 1", "Up to 3"... Nothing for optional pick-one groups: the badge says it all. */
function choiceRule(group: GroupLike, t: TFunction): string {
  const { min_choices: min, max_choices: max } = group
  if (min === 1 && max === 1) return t('menu.chooseOne')
  if (min === max) return t('menu.chooseExactly', { count: min })
  if (min === 0) return max === 1 ? '' : t('menu.chooseUpTo', { count: max })
  return t('menu.chooseBetween', { min, max })
}

function QuantityStepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const { t } = useTranslation()
  const button =
    'grid size-10 place-items-center rounded-full bg-stone-100 text-lg font-bold hover:bg-stone-200 disabled:opacity-40'
  return (
    <div role="group" aria-label={t('menu.quantity')} className="flex items-center gap-2">
      <button
        type="button"
        aria-label={t('menu.decrease')}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
        className={button}
      >
        −
      </button>
      <span aria-live="polite" className="w-6 text-center font-semibold">
        {value}
      </span>
      <button
        type="button"
        aria-label={t('menu.increase')}
        disabled={value >= MAX_QUANTITY}
        onClick={() => onChange(value + 1)}
        className={button}
      >
        +
      </button>
    </div>
  )
}
