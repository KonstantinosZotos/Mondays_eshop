import { useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router'

import { cookieTexts } from '../content/cookies'
import {
  ADS_ID,
  closeCookieSettings,
  type Consent,
  GA_ID,
  getConsentState,
  getServerConsentState,
  saveConsent,
  subscribeConsent,
  TRACKING,
} from '../lib/consent'
import { localizedPath } from '../lib/paths'
import { useLang } from '../lib/useLang'

function useConsentState() {
  return useSyncExternalStore(subscribeConsent, getConsentState, getServerConsentState)
}

/**
 * The cookie banner, at the bottom of the screen. It doesn't block the page.
 * Accept and reject look the same and sit side by side, as the Greek data
 * protection authority asks. "Settings" lets the visitor choose per category.
 */
export function CookieBanner() {
  const { ready, consent, settingsOpen } = useConsentState()
  if (!TRACKING || !ready || (consent && !settingsOpen)) return null
  // a new key each time it opens, so the choices start from the saved ones
  return <Banner key={String(settingsOpen)} saved={consent} startInSettings={settingsOpen} />
}

function Banner({ saved, startInSettings }: { saved: Consent | null; startInSettings: boolean }) {
  const { lang } = useLang()
  const t = cookieTexts[lang]
  const [detailed, setDetailed] = useState(startInSettings)
  const [choice, setChoice] = useState<Consent>(saved ?? { analytics: false, marketing: false })
  const categories = (['analytics', 'marketing'] as const).filter((category) =>
    category === 'analytics' ? GA_ID : ADS_ID,
  )

  return (
    <section className="cookie-banner" role="dialog" aria-labelledby="cookie-title">
      <div className="cookie-head">
        <h2 id="cookie-title">{t.title}</h2>
        {saved && (
          <button
            type="button"
            className="cookie-close"
            onClick={closeCookieSettings}
            aria-label={t.close}
          >
            ×
          </button>
        )}
      </div>
      <p>
        {ADS_ID ? t.text.both : t.text.analytics}{' '}
        <Link to={localizedPath('legal/cookies', lang)}>{t.more}</Link>
      </p>

      {detailed && (
        <ul className="cookie-categories">
          <li>
            <label>
              <input type="checkbox" checked disabled />
              <span>
                <b>{t.categories.necessary.name}</b>
                {t.categories.necessary.text}
              </span>
            </label>
          </li>
          {categories.map((category) => (
            <li key={category}>
              <label>
                <input
                  type="checkbox"
                  checked={choice[category]}
                  onChange={(event) => setChoice({ ...choice, [category]: event.target.checked })}
                />
                <span>
                  <b>{t.categories[category].name}</b>
                  {t.categories[category].text}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}

      <div className="cookie-actions">
        <button type="button" onClick={() => saveConsent({ analytics: true, marketing: true })}>
          {t.accept}
        </button>
        <button type="button" onClick={() => saveConsent({ analytics: false, marketing: false })}>
          {t.reject}
        </button>
        {detailed ? (
          <button type="button" className="cookie-secondary" onClick={() => saveConsent(choice)}>
            {t.save}
          </button>
        ) : (
          <button type="button" className="cookie-secondary" onClick={() => setDetailed(true)}>
            {t.settings}
          </button>
        )}
      </div>
    </section>
  )
}
