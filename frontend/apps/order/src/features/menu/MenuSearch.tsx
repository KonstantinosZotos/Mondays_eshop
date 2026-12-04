import { useTranslation } from 'react-i18next'

/** "Search the menu" box with a clear (×) button; Escape clears it too. */
export function MenuSearch({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="relative">
      <span aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2">
        🔍
      </span>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => event.key === 'Escape' && onChange('')}
        aria-label={t('menu.search')}
        placeholder={t('menu.search')}
        autoComplete="off"
        enterKeyHint="search"
        className="w-full rounded-full bg-white py-2.5 pr-11 pl-11 ring-1 ring-stone-300 outline-none focus:ring-2 focus:ring-brand-500 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label={t('menu.clearSearch')}
          className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-xl text-stone-500 hover:bg-stone-100"
        >
          ×
        </button>
      )}
    </div>
  )
}
