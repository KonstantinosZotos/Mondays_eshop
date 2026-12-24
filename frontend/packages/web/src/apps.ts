/**
 * The mobile apps in the stores: their links, and which store suits the
 * visitor's phone (the websites show the matching "Get it on" badge).
 */

export const APP_LINKS = {
  android: 'https://play.google.com/store/apps/details?id=gr.mondayscafe.order',
  // Filled in once the App Store publishes the app (its Apple ID, from App
  // Store Connect → App Information). Empty = the App Store badge is hidden.
  ios: '',
} as const

export type AppPlatform = 'android' | 'ios'

/**
 * The visitor's phone, from the browser: Android, iPhone/iPad, or null for
 * computers and anything else (they see both badges).
 */
export function appPlatform(userAgent: string, maxTouchPoints = 0): AppPlatform | null {
  if (/android/i.test(userAgent)) return 'android'
  if (/iphone|ipad|ipod/i.test(userAgent)) return 'ios'
  // iPads ask for desktop pages and say "Macintosh"; Macs have no touch screen.
  if (/macintosh/i.test(userAgent) && maxTouchPoints > 1) return 'ios'
  return null
}

/** This browser's phone (call in the browser only, not while pre-building pages). */
export function visitorPlatform(): AppPlatform | null {
  return appPlatform(navigator.userAgent, navigator.maxTouchPoints)
}

/** The store badges to show: the phone's own store, or every published one on computers. */
export function badgesFor(platform: AppPlatform | null): AppPlatform[] {
  const published = (['ios', 'android'] as const).filter((p) => APP_LINKS[p] !== '')
  return platform ? published.filter((p) => p === platform) : [...published]
}
