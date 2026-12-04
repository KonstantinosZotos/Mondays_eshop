/**
 * Address input with suggestions from Google Places.
 *
 * Built as an accessible "combobox" (WAI-ARIA pattern): arrow keys move
 * through the suggestions, Enter picks one, Escape closes the list, and
 * screen readers announce the highlighted suggestion.
 */
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  type AddressSuggestion,
  isAddressSearchAvailable,
  type PickedAddress,
  searchAddresses,
} from '../../lib/places'

interface Props {
  label: string
  onPick: (address: PickedAddress) => void
  /**
   * Called as soon as the customer edits the text: the address picked before
   * no longer applies, so screens should stop showing results for it.
   */
  onEdit?: () => void
  initialValue?: string
}

export function AddressSearch({ label, onPick, onEdit, initialValue = '' }: Props) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const [text, setText] = useState(initialValue) // what the input shows
  const [query, setQuery] = useState('') // what the customer typed (drives the search)
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [failed, setFailed] = useState(false)

  // Search 250 ms after the customer stops typing, not on every keystroke.
  useEffect(() => {
    if (query.trim().length < 3) return // too short to search (cleared in onChange)
    let cancelled = false
    const timer = setTimeout(() => {
      searchAddresses(query, i18n.language)
        .then((results) => {
          if (cancelled) return
          setSuggestions(results)
          setActive(-1)
          setOpen(true)
          setFailed(false)
        })
        .catch(() => !cancelled && setFailed(true))
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query, i18n.language])

  if (!isAddressSearchAvailable()) {
    return <p className="text-sm text-stone-500">{t('setup.searchUnavailable')}</p>
  }

  function pick(suggestion: AddressSuggestion) {
    setOpen(false)
    setText(`${suggestion.mainText}, ${suggestion.secondaryText}`)
    suggestion
      .pick()
      .then((address) => {
        setText(address.label)
        onPick(address)
      })
      .catch(() => setFailed(true))
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((index) => (index + 1) % suggestions.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => (index <= 0 ? suggestions.length - 1 : index - 1))
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault()
      pick(suggestions[active])
    } else if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  const showList = open && suggestions.length > 0
  const optionId = (index: number) => `${id}-option-${index}`

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
        autoComplete="off"
        placeholder={t('setup.addressPlaceholder')}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          setQuery(event.target.value)
          onEdit?.()
          if (event.target.value.trim().length < 3) setSuggestions([])
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-200"
      />
      {failed && <p className="mt-1 text-sm text-red-700">{t('setup.searchFailed')}</p>}

      {showList && (
        // Part of the layout (not floating over it), so it is never cut off by a
        // scrolling container such as the "Change" popup, and the page grows instead.
        <div className="mt-1 overflow-hidden rounded-xl bg-white shadow-md ring-1 ring-stone-200">
          <ul id={`${id}-list`} role="listbox" aria-label={label}>
            {suggestions.map((suggestion, index) => (
              <li
                key={suggestion.id}
                id={optionId(index)}
                role="option"
                aria-selected={index === active}
                // Keep focus in the input, so the blur above doesn't close the list first.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(suggestion)}
                className="cursor-pointer px-4 py-2.5 aria-selected:bg-brand-50 hover:bg-stone-50"
              >
                <span className="block font-medium">{suggestion.mainText}</span>
                <span className="block text-sm text-stone-500">{suggestion.secondaryText}</span>
              </li>
            ))}
          </ul>
          {/* Google requires attribution when showing its suggestions without a map. */}
          <p className="border-t border-stone-100 px-4 py-1.5 text-right text-xs text-stone-500">
            Google Maps
          </p>
        </div>
      )}
    </div>
  )
}
