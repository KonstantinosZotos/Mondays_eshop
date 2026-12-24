/**
 * Cookie consent and Google's tags (Analytics, and Ads if set), shared by
 * mondayscafe.gr and order.mondayscafe.gr.
 *
 * Nothing from Google loads until the visitor agrees: the law (ePrivacy, and
 * the Greek data protection authority's guidance) needs consent first, and
 * "Reject" must be as easy as "Accept". The choice is kept in a cookie for
 * mondayscafe.gr and its subdomains, so the visitor is asked once for both
 * sites. It is asked again after 12 months, or when the footer's "Cookie
 * settings" is pressed.
 *
 * Each site makes its own `createConsent` with its build settings (only
 * production builds set them, so test visits don't count). With no IDs, the
 * site sets no cookies and shows no banner.
 */

export const CONSENT_KEY = 'mondays-consent'
const VERSION = 1 // raise it when the categories change, to ask everyone again
const MAX_AGE_SECONDS = 365 * 24 * 60 * 60

export interface Consent {
  analytics: boolean
  marketing: boolean
}

export interface ConsentState {
  ready: boolean // false while a page is prerendered: the choice is only known in the browser
  consent: Consent | null // null: not chosen yet
  settingsOpen: boolean
}

interface Saved extends Consent {
  version: number
  savedAt: number
}

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

// --- where the choice is kept ----------------------------------------------------------------

/**
 * ".mondayscafe.gr" on order.mondayscafe.gr and mondayscafe.gr, so both see
 * the same cookie. Nothing on localhost or an IP address: there the cookie
 * stays on that host (and cookies ignore the port, so the local dev servers
 * share it too).
 */
export function cookieDomain(hostname: string): string {
  if (!hostname.includes('.') || /^[\d.]+$/.test(hostname)) return ''
  return `.${hostname.split('.').slice(-2).join('.')}`
}

function readSaved(): Saved | null {
  const cookie = document.cookie
    .split('; ')
    .find((part) => part.startsWith(`${CONSENT_KEY}=`))
    ?.slice(CONSENT_KEY.length + 1)
  if (cookie) return parse(decodeURIComponent(cookie))
  // Before December 2026 mondayscafe.gr kept the choice in localStorage: move it to the cookie.
  const old = parse(localStorage.getItem(CONSENT_KEY))
  localStorage.removeItem(CONSENT_KEY)
  if (old) writeSaved(old, Math.max(0, MAX_AGE_SECONDS - (Date.now() - old.savedAt) / 1000))
  return old
}

function parse(text: string | null): Saved | null {
  try {
    return JSON.parse(text ?? 'null') as Saved | null
  } catch {
    return null
  }
}

function writeSaved(saved: Saved, maxAge = MAX_AGE_SECONDS) {
  const domain = cookieDomain(location.hostname)
  document.cookie = [
    `${CONSENT_KEY}=${encodeURIComponent(JSON.stringify(saved))}`,
    `max-age=${Math.round(maxAge)}`,
    'path=/',
    'samesite=lax',
    ...(domain ? [`domain=${domain}`] : []),
    ...(location.protocol === 'https:' ? ['secure'] : []),
  ].join('; ')
}

// --- one site's consent ------------------------------------------------------------------------

export type ConsentControl = ReturnType<typeof createConsent>

export function createConsent({ gaId, adsId }: { gaId: string; adsId: string }) {
  const tracking = Boolean(gaId || adsId)
  const serverState: ConsentState = { ready: false, consent: null, settingsOpen: false }
  let state: ConsentState | null = null
  const listeners = new Set<() => void>()
  const configured = { analytics: false, marketing: false }

  function readConsent(): Consent | null {
    const saved = readSaved()
    if (!saved || saved.version !== VERSION || Date.now() - saved.savedAt > MAX_AGE_SECONDS * 1000)
      return null
    return { analytics: saved.analytics, marketing: saved.marketing }
  }

  function getState(): ConsentState {
    state ??= { ready: true, consent: readConsent(), settingsOpen: false }
    return state
  }

  function update(next: Partial<ConsentState>) {
    state = { ...getState(), ...next }
    listeners.forEach((listener) => listener())
  }

  /**
   * Start (or adjust) Google's tags for a choice. Called when the visitor
   * chooses, and on every page load with the saved choice. Google's script is
   * only added once something is accepted.
   */
  function applyConsent(consent: Consent) {
    if (!tracking || typeof window === 'undefined') return
    const analytics = consent.analytics && Boolean(gaId)
    const marketing = consent.marketing && Boolean(adsId)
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
      script.src = `https://www.googletagmanager.com/gtag/js?id=${analytics ? gaId : adsId}`
      document.head.append(script)
    } else {
      window.gtag('consent', 'update', signals)
    }
    // page views of later pages are sent by Analytics itself, as the address changes
    if (analytics && !configured.analytics) window.gtag('config', gaId)
    if (marketing && !configured.marketing) window.gtag('config', adsId)
    configured.analytics ||= analytics
    configured.marketing ||= marketing

    if (!analytics) removeCookies(/^_ga/)
    if (!marketing) removeCookies(/^_gcl/)
  }

  return {
    gaId,
    adsId,
    tracking,
    readConsent,
    applyConsent,
    getState,
    getServerState: () => serverState,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    saveConsent(consent: Consent) {
      writeSaved({ ...consent, version: VERSION, savedAt: Date.now() })
      applyConsent(consent)
      update({ consent, settingsOpen: false })
    },
    openSettings: () => update({ settingsOpen: true }),
    closeSettings: () => update({ settingsOpen: false }),
    /**
     * Send an event to Analytics (e.g. "purchase"), only if the visitor
     * accepted statistics on this page view. Otherwise nothing happens.
     */
    track(name: string, params: Record<string, unknown> = {}) {
      if (configured.analytics) window.gtag?.('event', name, params)
    },
  }
}

/** Delete cookies Google already set, after the visitor withdrew consent. */
function removeCookies(name: RegExp) {
  const host = location.hostname
  const domains = ['', host, cookieDomain(host)].filter((domain, i) => i === 0 || domain)
  for (const cookie of document.cookie.split(';')) {
    const cookieName = cookie.split('=')[0].trim()
    if (!name.test(cookieName)) continue
    for (const domain of domains) {
      document.cookie = `${cookieName}=; max-age=0; path=/${domain ? `; domain=${domain}` : ''}`
    }
  }
}

// --- the banner's words, the same on both sites ----------------------------------------------

export const consentTexts = {
  el: {
    title: 'Cookies',
    text: {
      analytics:
        'Με τη συγκατάθεσή σας, χρησιμοποιούμε cookies για να μετράμε συγκεντρωτικά πόσοι επισκέπτονται το site και ποιες σελίδες διαβάζουν.',
      both: 'Με τη συγκατάθεσή σας, χρησιμοποιούμε cookies για να μετράμε την επισκεψιμότητα του site και την απόδοση των διαφημίσεών μας.',
    },
    more: 'Περισσότερα',
    accept: 'ΑΠΟΔΟΧΗ ΟΛΩΝ',
    reject: 'ΑΠΟΡΡΙΨΗ',
    settings: 'ΡΥΘΜΙΣΕΙΣ',
    save: 'ΑΠΟΘΗΚΕΥΣΗ ΕΠΙΛΟΓΩΝ',
    close: 'Κλείσιμο',
    footerLink: 'Ρυθμίσεις cookies',
    categories: {
      necessary: {
        name: 'Απαραίτητα',
        text: 'Θυμούνται τις επιλογές σας για τα cookies, το καλάθι και τη σύνδεσή σας. Είναι πάντα ενεργά.',
      },
      analytics: {
        name: 'Στατιστικά (Google Analytics)',
        text: 'Μας δείχνουν συγκεντρωτικά πόσοι επισκέπτονται το site, ποιες σελίδες διαβάζουν και πόσοι ολοκληρώνουν μια παραγγελία.',
      },
      marketing: {
        name: 'Διαφημίσεις (Google Ads)',
        text: 'Μετρούν αν οι διαφημίσεις μας στη Google φέρνουν επισκέψεις, και μπορεί να σας δείχνουν διαφημίσεις μας σε άλλα sites.',
      },
    },
  },
  en: {
    title: 'Cookies',
    text: {
      analytics:
        'With your consent, we use cookies to measure, in aggregate, how many people visit the site and which pages they read.',
      both: 'With your consent, we use cookies to measure visits to the site and how well our ads work.',
    },
    more: 'Learn more',
    accept: 'ACCEPT ALL',
    reject: 'REJECT',
    settings: 'SETTINGS',
    save: 'SAVE CHOICES',
    close: 'Close',
    footerLink: 'Cookie settings',
    categories: {
      necessary: {
        name: 'Necessary',
        text: 'Remember your cookie choices, your cart and your login. Always on.',
      },
      analytics: {
        name: 'Statistics (Google Analytics)',
        text: 'Show us, in aggregate, how many people visit the site, which pages they read and how many complete an order.',
      },
      marketing: {
        name: 'Advertising (Google Ads)',
        text: 'Measure whether our Google ads bring visits, and may show you our ads on other sites.',
      },
    },
  },
}
