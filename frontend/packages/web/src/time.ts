/** Times are shown in the stores' time zone with a 24-hour clock: "15:58". */
export const STORE_TIME_ZONE = 'Europe/Athens'

export function formatTime(moment: string | Date, language: string): string {
  return new Intl.DateTimeFormat(language === 'el' ? 'el-GR' : 'en-GB', {
    timeZone: STORE_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23', // Greek formatting would otherwise use "03:58 μ.μ."
  }).format(new Date(moment))
}

/** Date and time for lists: "7 Δεκ 2026, 15:58". */
export function formatDateTime(moment: string | Date, language: string): string {
  return new Intl.DateTimeFormat(language === 'el' ? 'el-GR' : 'en-GB', {
    timeZone: STORE_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(moment))
}

/** A date for texts: "4 Δεκ 2027". */
export function formatDate(moment: string | Date, language: string): string {
  return new Intl.DateTimeFormat(language === 'el' ? 'el-GR' : 'en-GB', {
    timeZone: STORE_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(moment))
}
