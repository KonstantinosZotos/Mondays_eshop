/**
 * "Opens tomorrow at 07:00": describes a store's next opening time.
 * Dates are compared in Athens time, where the stores are, whatever the
 * visitor's own time zone.
 */
import type { TFunction } from 'i18next'

const STORE_TIME_ZONE = 'Europe/Athens'

function athensDate(moment: Date): string {
  // en-CA formats dates as YYYY-MM-DD, convenient for comparing days.
  return new Intl.DateTimeFormat('en-CA', { timeZone: STORE_TIME_ZONE }).format(moment)
}

function daysBetween(from: Date, to: Date): number {
  const day = (moment: Date) => Date.parse(`${athensDate(moment)}T00:00:00Z`)
  return Math.round((day(to) - day(from)) / 86_400_000)
}

export function describeNextOpening(
  nextOpeningAt: string,
  t: TFunction,
  language: string,
  now: Date = new Date(),
): string {
  const opening = new Date(nextOpeningAt)
  const locale = language === 'el' ? 'el-GR' : 'en-GB'
  const time = new Intl.DateTimeFormat(locale, {
    timeZone: STORE_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  }).format(opening)

  const days = daysBetween(now, opening)
  if (days <= 0) return t('stores.opensToday', { time })
  if (days === 1) return t('stores.opensTomorrow', { time })
  const day = new Intl.DateTimeFormat(locale, {
    timeZone: STORE_TIME_ZONE,
    weekday: 'long',
  }).format(opening)
  return t('stores.opensOn', { day, time })
}
