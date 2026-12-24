import { consentTexts } from '@mondays/web'
import { useTranslation } from 'react-i18next'

import { consent } from '../lib/consent'
import { sitePage } from '../lib/site'
import { AppBadges } from './AppBadges'

const SITE_LINKS = [
  { path: '', label: 'footer.home' },
  { path: 'stores', label: 'footer.stores' },
  { path: 'rewards', label: 'footer.rewards' },
  { path: 'contact', label: 'footer.contact' },
] as const

const LEGAL_LINKS = [
  { path: 'legal/terms', label: 'footer.terms' },
  { path: 'legal/privacy', label: 'footer.privacy' },
  { path: 'legal/cookies', label: 'footer.cookies' },
] as const

/** Links back to the marketing site and its legal pages, on every page. */
export function Footer() {
  const { t, i18n } = useTranslation()
  const link = ({ path, label }: { path: string; label: string }) => (
    <li key={path}>
      <a href={sitePage(path, i18n.language)} className="hover:text-stone-900 hover:underline">
        {t(label)}
      </a>
    </li>
  )

  return (
    <footer className="mt-12 border-t border-stone-200 bg-white pb-28">
      <div className="mx-auto max-w-6xl space-y-3 px-4 py-6 text-sm text-stone-600">
        <nav aria-label={t('footer.site')}>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 font-semibold">{SITE_LINKS.map(link)}</ul>
        </nav>
        <nav aria-label={t('footer.legal')}>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {LEGAL_LINKS.map(link)}
            {consent.tracking && (
              <li>
                <button
                  type="button"
                  onClick={consent.openSettings}
                  className="hover:text-stone-900 hover:underline"
                >
                  {consentTexts[i18n.language === 'en' ? 'en' : 'el'].footerLink}
                </button>
              </li>
            )}
          </ul>
        </nav>
        <div className="space-y-2 pt-2">
          <p className="font-semibold text-stone-800">{t('appPromo.footer')}</p>
          <AppBadges />
        </div>
        <p className="text-xs text-stone-500">© Monday&apos;s</p>
      </div>
    </footer>
  )
}
