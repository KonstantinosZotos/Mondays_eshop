/**
 * Greek and English texts (react-i18next), the same wording as the website.
 *
 * The first time, the app follows the phone's language (English phones get
 * English, everything else Greek); a choice made in the app is remembered.
 * The language is also sent to the API, so product names come back in it.
 */
import { getLocales } from 'expo-localization'
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import { persisted } from '../lib/persisted'
import el from './el.json'
import en from './en.json'

export const LANGUAGES = ['el', 'en'] as const
export type Language = (typeof LANGUAGES)[number]

const savedLanguage = persisted('mondays.language')

function phoneLanguage(): Language {
  return getLocales()[0]?.languageCode === 'en' ? 'en' : 'el'
}

void i18n.use(initReactI18next).init({
  resources: { el: { translation: el }, en: { translation: en } },
  lng: phoneLanguage(),
  fallbackLng: 'el',
  interpolation: { escapeValue: false }, // React Native shows text as is
})

/** At start-up: switch to the language chosen earlier, if any. */
export async function loadLanguage(): Promise<void> {
  const saved = await savedLanguage.load()
  if (LANGUAGES.includes(saved as Language)) await i18n.changeLanguage(saved as Language)
}

export async function chooseLanguage(language: Language): Promise<void> {
  savedLanguage.set(language)
  await i18n.changeLanguage(language)
}

export function currentLanguage(): Language {
  return (i18n.resolvedLanguage ?? 'el') as Language
}

export default i18n
