import type { Store } from '@mondays/api'
import { formatTime } from '@mondays/web'

import { fill } from '../content/home'
import { storesText } from '../content/stores'
import type { Lang } from './paths'

/**
 * Capitals the Greek way: no accents ("Καλλιθέα" -> "ΚΑΛΛΙΘΕΑ").
 * JavaScript's toUpperCase keeps them ("ΚΑΛΛΙΘΈΑ").
 */
export function caps(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()
}

/** "Monday's Καλλιθέα" -> "Καλλιθέα": the place, without the brand. */
export function placeName(store: Store): string {
  return store.name.replace(/^Monday['’]s\s+/i, '')
}

/** "Monday's Καλλιθέα" -> "ΚΑΛΛΙΘΕΑ": the brand is already everywhere on the page. */
export function shortName(store: Store): string {
  return caps(placeName(store))
}

/**
 * The week's opening hours, Monday first: [['07:00 – 21:00'], [], ...]. A
 * day can have several spans (closed at lunch); an empty day is closed.
 */
export function weeklyHours(store: Store): string[][] {
  const week: string[][] = Array.from({ length: 7 }, () => [])
  for (const span of store.opening_hours) {
    week[span.weekday].push(`${span.opens_at.slice(0, 5)} – ${span.closes_at.slice(0, 5)}`)
  }
  return week
}

/** Today in Athens, Monday = 0 (like the API). */
export function todayInAthens(now = new Date()): number {
  const day = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    timeZone: 'Europe/Athens',
  }).format(now)
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(day)
}

/** "07:00 – 21:00" when every store keeps the same hours every day, else null. */
export function sharedDailyHours(stores: Store[]): string | null {
  const spans = new Set<string>()
  for (const store of stores) {
    if (store.opening_hours.length !== 7) return null
    for (const day of store.opening_hours)
      spans.add(`${day.opens_at.slice(0, 5)} – ${day.closes_at.slice(0, 5)}`)
  }
  return spans.size === 1 ? [...spans][0] : null
}

/** Open in Google Maps with directions to the store. */
export function directionsUrl(store: Store): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${store.latitude},${store.longitude}`
}

/** A tel: link for the store's phone, and how it reads: "210 951 9775". */
export function phoneText(phone: string): string {
  return phone.replace(/^\+30/, '').replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3')
}

/** "ΑΝΟΙΧΤΟ ΤΩΡΑ", or "ΚΛΕΙΣΤΟ · ΑΝΟΙΓΕΙ 07:00". A paused store is open, just not online. */
export function storeStatus(store: Store, lang: Lang): { open: boolean; text: string } {
  const t = storesText[lang]
  if (store.status !== 'closed') return { open: true, text: t.open }
  if (!store.next_opening_at) return { open: false, text: t.closed }
  return { open: false, text: fill(t.opensAt, { time: formatTime(store.next_opening_at, lang) }) }
}
