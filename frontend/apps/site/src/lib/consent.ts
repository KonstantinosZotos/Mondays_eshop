/**
 * Cookie consent and Google's tags (Analytics, and Ads if set).
 *
 * Nothing from Google loads until the visitor agrees: the law (ePrivacy, and
 * the Greek data protection authority's guidance) needs consent first, and
 * "Reject" must be as easy as "Accept". The choice is kept in the browser's
 * localStorage (it isn't sent anywhere) and asked again after 12 months, or
 * when the footer's "Cookie settings" is pressed.
 *
 * Build settings (only production builds set them, so test visits don't
 * count): VITE_GA_ID (Google Analytics, G-…) and VITE_GOOGLE_ADS_ID (AW-…).
 * With neither, the site sets no cookies and shows no banner.
 */

export const GA_ID: string = import.meta.env.VITE_GA_ID ?? ''
export const ADS_ID: string = import.meta.env.VITE_GOOGLE_ADS_ID ?? ''
export const TRACKING = Boolean(GA_ID || ADS_ID)

export const CONSENT_KEY = 'mondays-consent'
const VERSION = 1 // raise it when the categories change, to ask everyone again
const MAX_AGE = 365 * 24 * 60 * 60 * 1000

export interface Consent {
  analytics: boolean
  marketing: boolean
}

export interface ConsentState {
  ready: boolean // false while the page is built: the choice is only known in the browser
  consent: Consent | null // null: not chosen yet
  settingsOpen: boolean
}

// --- the stored choice --------------------------------------------------------------------

export function readConsent(): Consent | null {
  try {
    const saved = JSON.parse(localStorage.getItem(CONSENT_KEY) ?? 'null') as
      (Consent & { version: number; savedAt: number }) | null
    if (!saved || saved.version !== VERSION || Date.now() - saved.savedAt > MAX_AGE) return null
    return { analytics: saved.analytics, marketing: saved.marketing }
  } catch {
    return null
  }
}

// --- a tiny store, so the banner and the footer button share the state -------------------

const SERVER_STATE: ConsentState = { ready: false, consent: null, settingsOpen: false }
let state: ConsentState | null = null
const listeners = new Set<() => void>()

function update(next: Partial<ConsentState>) {
  state = { ...getConsentState(), ...next }
  listeners.forEach((listener) => listener())
}

export function getConsentState(): ConsentState {
  state ??= { ready: true, consent: readConsent(), settingsOpen: false }
  return state
}

export function getServerConsentState(): ConsentState {
  return SERVER_STATE
}

export function subscribeConsent(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function saveConsent(consent: Consent) {
  localStorage.setItem(
    CONSENT_KEY,
    JSON.stringify({ ...consent, version: VERSION, savedAt: Date.now() }),
  )
  applyConsent(consent)
  update({ consent, settingsOpen: false })
}

export function openCookieSettings() {
  update({ settingsOpen: true })
}

export function closeCookieSettings() {
  update({ settingsOpen: false })
}

// --- Google's tags ---------------------------------------------------------------------------

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

const configured = { analytics: false, marketing: false }

/**
 * Start (or adjust) Google's tags for a choice. Called when the visitor
 * chooses, and on every page load with the saved choice. Google's script is
 * only added once something is accepted.
 */
export function applyConsent(consent: Consent) {
  if (!TRACKING || typeof window === 'undefined') return
  const analytics = consent.analytics && Boolean(GA_ID)
  const marketing = consent.marketing && Boolean(ADS_ID)
  const signals = {
    analytics_storage: analytics ? 'granted' : 'denied',
    ad_storage: marketing ? 'granted' : 'denied',
    ad_user_data: marketing ? 'granted' : 'denied',
    ad_personalization: marketing ? 'granted' : 'denied',
  }

  if (!window.gtag) {
    if (!analytics && !marketing) return // nothing accepted: load nothing
    window.dataLayer = window.dataLayer ?? []
    window.gtag = function gtag() {
      // Google's script reads the `arguments` object itself, not an array
      // oxlint-disable-next-line prefer-rest-params
      window.dataLayer?.push(arguments)
    }
    window.gtag('consent', 'default', signals)
    window.gtag('js', new Date())
    const script = document.createElement('script')
    script.async = true
    script.src = `https://www.googletagmanager.com/gtag/js?id=${analytics ? GA_ID : ADS_ID}`
    document.head.append(script)
  } else {
    window.gtag('consent', 'update', signals)
  }
  // page views of later pages are sent by Analytics itself, as the address changes
  if (analytics && !configured.analytics) window.gtag('config', GA_ID)
  if (marketing && !configured.marketing) window.gtag('config', ADS_ID)
  configured.analytics ||= analytics
  configured.marketing ||= marketing

  if (!analytics) removeCookies(/^_ga/)
  if (!marketing) removeCookies(/^_gcl/)
}

/** Delete cookies Google already set, after the visitor withdrew consent. */
function removeCookies(name: RegExp) {
  const host = location.hostname
  const domains = ['', host, `.${host.split('.').slice(-2).join('.')}`]
  for (const cookie of document.cookie.split(';')) {
    const cookieName = cookie.split('=')[0].trim()
    if (!name.test(cookieName)) continue
    for (const domain of domains) {
      document.cookie = `${cookieName}=; max-age=0; path=/${domain ? `; domain=${domain}` : ''}`
    }
  }
}
