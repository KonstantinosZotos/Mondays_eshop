/**
 * Greek and English texts of the app (react-i18next).
 *
 * Components call t('menu.addToCart') and get the text in the current
 * language. The chosen language is remembered in the browser and also sent to
 * the API, so product names come back in the same language.
 */
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import el from './el.json'
import en from './en.json'

export const LANGUAGES = ['el', 'en'] as const
export type Language = (typeof LANGUAGES)[number]

const STORAGE_KEY = 'mondays.language'

function savedLanguage(): Language {
  const saved = localStorage.getItem(STORAGE_KEY)
  return LANGUAGES.includes(saved as Language) ? (saved as Language) : 'el'
}

void i18n.use(initReactI18next).init({
  resources: { el: { translation: el }, en: { translation: en } },
  lng: savedLanguage(),
  fallbackLng: 'el',
  interpolation: { escapeValue: false }, // React already escapes text
})

// Keep the page's lang attribute (used by screen readers) and the saved choice in sync.
document.documentElement.lang = i18n.language
i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language
  localStorage.setItem(STORAGE_KEY, language)
})

export function currentLanguage(): Language {
  return (i18n.resolvedLanguage ?? 'el') as Language
}

export default i18n
