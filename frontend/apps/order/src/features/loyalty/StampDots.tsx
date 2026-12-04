/**
 * A stamp card's circles: brown = stamps collected, green = stamps this order
 * will add (at checkout), white = still to collect.
 */
import { useTranslation } from 'react-i18next'

export function StampDots({
  stamps,
  required,
  upcoming = 0,
  small = false,
}: {
  stamps: number
  required: number
  upcoming?: number
  small?: boolean
}) {
  const { t } = useTranslation()
  const filled = Math.min(Math.max(stamps, 0), required)
  const coming = Math.min(upcoming, required - filled)
  const size = small ? 'size-3' : 'size-7'
  const label =
    coming > 0
      ? t('stamps.progressWithUpcoming', { stamps: filled, required, upcoming: coming })
      : t('stamps.progress', { stamps: filled, required })

  return (
    <span role="img" aria-label={label} className="flex flex-wrap gap-1">
      {Array.from({ length: required }, (_, index) => (
        <span
          key={index}
          className={`${size} rounded-full ${
            index < filled
              ? 'bg-cocoa-500'
              : index < filled + coming
                ? 'bg-brand-500'
                : 'bg-white ring-1 ring-cocoa-500/40'
          }`}
        />
      ))}
    </span>
  )
}
