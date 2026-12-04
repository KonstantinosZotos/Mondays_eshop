import { useTranslation } from 'react-i18next'

import type { ReorderResult } from './useReorder'

/** On the menu after "order again": what was added and what wasn't. */
export function ReorderNotice({ result, onClose }: { result: ReorderResult; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-2xl bg-brand-50 p-4 text-sm text-brand-900 ring-1 ring-brand-200"
    >
      <div className="flex-1 space-y-1">
        <p className="font-semibold">
          {result.added > 0 ? t('reorder.added', { count: result.added }) : t('reorder.none')}
        </p>
        {result.added > 0 && result.skipped > 0 && (
          <p>{t('reorder.skipped', { count: result.skipped })}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={t('reorder.close')}
        className="-m-1 grid size-8 place-items-center rounded-full text-lg hover:bg-brand-100"
      >
        ×
      </button>
    </div>
  )
}
