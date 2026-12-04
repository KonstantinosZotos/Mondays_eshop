import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

export function LoadingState() {
  const { t } = useTranslation()
  return (
    <div role="status" className="flex justify-center py-16 text-stone-500">
      <span className="size-6 animate-spin rounded-full border-2 border-stone-300 border-t-brand-600" />
      <span className="sr-only">{t('app.loading')}</span>
    </div>
  )
}

export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  const { t } = useTranslation()
  return (
    <div role="alert" className="py-16 text-center">
      <p className="text-stone-700">{t('app.error')}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-full bg-brand-700 px-5 py-2 font-semibold text-white hover:bg-brand-800"
        >
          {t('app.retry')}
        </button>
      )}
    </div>
  )
}

export function NotFoundState({ message }: { message?: string }) {
  const { t } = useTranslation()
  return (
    <div className="py-16 text-center">
      <p className="text-stone-700">{message ?? t('app.notFound')}</p>
      <Link to="/" className="mt-4 inline-block font-semibold text-brand-700 underline">
        {t('app.backHome')}
      </Link>
    </div>
  )
}
