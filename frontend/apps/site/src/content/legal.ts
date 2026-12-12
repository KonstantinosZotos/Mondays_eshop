/**
 * The legal pages. The documents are the previous mondayscafe.gr's, in
 * src/content/legal/*.el.md (fixed: two links that pointed to other websites;
 * added 2026-12: the app section and the service providers in privacy). They exist in Greek only: the English pages say so and
 * show the Greek text, which is the one that applies.
 */
import cookies from './legal/cookies.el.md?raw'
import privacy from './legal/privacy.el.md?raw'
import terms from './legal/terms.el.md?raw'
import type { Lang } from '../lib/paths'

export type LegalDocument = 'terms' | 'privacy' | 'cookies'

export const legalDocuments: Record<LegalDocument, string> = { terms, privacy, cookies }

export const legal = {
  el: {
    terms: { title: 'ΟΡΟΙ ΧΡΗΣΗΣ', meta: "Όροι χρήσης · Monday's" },
    privacy: {
      title: 'ΠΡΟΣΤΑΣΙΑ ΔΕΔΟΜΕΝΩΝ',
      meta: "Δήλωση προστασίας προσωπικών δεδομένων · Monday's",
    },
    cookies: { title: 'ΠΟΛΙΤΙΚΗ COOKIES', meta: "Πολιτική cookies · Monday's" },
    label: 'ΝΟΜΙΚΑ',
    description:
      'Οι όροι χρήσης, η δήλωση προστασίας προσωπικών δεδομένων και η πολιτική cookies των Monday’s.',
    onlyGreek: '',
  },
  en: {
    terms: { title: 'TERMS OF USE', meta: "Terms of use · Monday's" },
    privacy: { title: 'PRIVACY', meta: "Privacy statement · Monday's" },
    cookies: { title: 'COOKIE POLICY', meta: "Cookie policy · Monday's" },
    label: 'LEGAL',
    description: 'Monday’s terms of use, privacy statement and cookie policy.',
    onlyGreek:
      'This document is available in Greek only. The Greek text below is the one that applies; for any question, write to info@mondayscafe.gr.',
  },
} satisfies Record<Lang, unknown>
