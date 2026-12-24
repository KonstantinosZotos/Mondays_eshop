import { type Consent, consentTexts } from '@mondays/web'
import { useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { consent as control } from '../lib/consent'
import { sitePage } from '../lib/site'

function useConsentState() {
  return useSyncExternalStore(control.subscribe, control.getState, control.getServerState)
}

/**
 * The cookie banner, the same as mondayscafe.gr's: one choice covers both
 * sites, so a visitor who already chose there doesn't see it here. It doesn't
 * block the page. Accept and reject look the same and sit side by side, as
 * the Greek data protection authority asks.
 */
export function CookieBanner() {
  const { consent, settingsOpen } = useConsentState()
  if (!control.tracking || (consent && !settingsOpen)) return null
  // a new key each time it opens, so the choices start from the saved ones
  return <Banner key={String(settingsOpen)} saved={consent} startInSettings={settingsOpen} />
}

const button =
  'h-11 rounded-[10px] text-base font-extrabold tracking-[0.06em] focus-visible:outline-2 focus-visible:outline-offset-2'

function Banner({ saved, startInSettings }: { saved: Consent | null; startInSettings: boolean }) {
  const { i18n } = useTranslation()
  const lang = i18n.language === 'en' ? 'en' : 'el'
  const t = consentTexts[lang]
  const [detailed, setDetailed] = useState(startInSettings)
  const [choice, setChoice] = useState<Consent>(saved ?? { analytics: false, marketing: false })
  const categories = (['analytics', 'marketing'] as const).filter((category) =>
    category === 'analytics' ? control.gaId : control.adsId,
  )

  return (
    <section
      role="dialog"
      aria-labelledby="cookie-title"
      className="fixed bottom-4 left-4 z-[60] max-h-[calc(100dvh-2rem)] w-[min(440px,calc(100vw-2rem))] overflow-y-auto rounded-[14px] bg-[#f4efe6] p-5 text-[0.95rem] leading-relaxed text-[#1c1712] shadow-[0_18px_50px_rgb(28_23_18/0.28)]"
    >
      <div className="mb-2 flex items-center justify-between">
        <h2 id="cookie-title" className="text-2xl font-black tracking-wide">
          {t.title}
        </h2>
        {saved && (
          <button
            type="button"
            onClick={control.closeSettings}
            aria-label={t.close}
            className="size-9 rounded-lg text-2xl hover:bg-[#d9cbb5]"
          >
            ×
          </button>
        )}
      </div>
      <p>
        {control.adsId ? t.text.both : t.text.analytics}{' '}
        <a href={sitePage('legal/cookies', lang)} className="underline">
          {t.more}
        </a>
      </p>

      {detailed && (
        <ul className="mt-4 mb-1 grid gap-3">
          <li>
            <label className="flex items-start gap-3">
              <input type="checkbox" checked disabled className="mt-0.5 size-5 flex-none" />
              <span>
                <b className="block">{t.categories.necessary.name}</b>
                {t.categories.necessary.text}
              </span>
            </label>
          </li>
          {categories.map((category) => (
            <li key={category}>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={choice[category]}
                  onChange={(event) => setChoice({ ...choice, [category]: event.target.checked })}
                  className="mt-0.5 size-5 flex-none"
                />
                <span>
                  <b className="block">{t.categories[category].name}</b>
                  {t.categories[category].text}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}

      {/* accept and reject: the same look, side by side */}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => control.saveConsent({ analytics: true, marketing: true })}
          className={`${button} bg-[#1c1712] text-[#f4efe6] hover:bg-black`}
        >
          {t.accept}
        </button>
        <button
          type="button"
          onClick={() => control.saveConsent({ analytics: false, marketing: false })}
          className={`${button} bg-[#1c1712] text-[#f4efe6] hover:bg-black`}
        >
          {t.reject}
        </button>
        <button
          type="button"
          onClick={() => (detailed ? control.saveConsent(choice) : setDetailed(true))}
          className={`${button} col-span-2 border-2 border-[#1c1712] hover:bg-[#d9cbb5]`}
        >
          {detailed ? t.save : t.settings}
        </button>
      </div>
    </section>
  )
}
