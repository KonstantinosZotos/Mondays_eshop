/**
 * The site's cookie consent and Google's tags: the shared code in
 * @mondays/web (one choice for mondayscafe.gr and order.mondayscafe.gr),
 * with this build's settings: VITE_GA_ID (Google Analytics, G-…) and
 * VITE_GOOGLE_ADS_ID (AW-…). Only production builds set them.
 */
import { createConsent } from '@mondays/web'

export type { Consent, ConsentState } from '@mondays/web'

const consent = createConsent({
  gaId: import.meta.env.VITE_GA_ID ?? '',
  adsId: import.meta.env.VITE_GOOGLE_ADS_ID ?? '',
})

export const GA_ID = consent.gaId
export const ADS_ID = consent.adsId
export const TRACKING = consent.tracking

export const {
  readConsent,
  applyConsent,
  saveConsent,
  getState: getConsentState,
  getServerState: getServerConsentState,
  subscribe: subscribeConsent,
  openSettings: openCookieSettings,
  closeSettings: closeCookieSettings,
} = consent
