/**
 * On phones, a thin bar at the top suggesting the app, with the phone's own
 * store. Closing it hides it for 30 days. Not on the checkout page, where it
 * would only distract.
 */
import { badgesFor, visitorPlatform } from '@mondays/web'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import icon from '../assets/icon.png'
import { AppBadges } from './AppBadges'

const HIDDEN_UNTIL = 'mondays.appBanner.hiddenUntil'
const HIDE_FOR_MS = 30 * 24 * 60 * 60 * 1000

function hiddenNow(): boolean {
  return Number(localStorage.getItem(HIDDEN_UNTIL) ?? 0) > Date.now()
}

export function AppBanner() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const [platform] = useState(visitorPlatform)
  const [hidden, setHidden] = useState(hiddenNow)

  if (!platform || badgesFor(platform).length === 0 || hidden || pathname.endsWith('/checkout')) {
    return null
  }

  function close() {
    localStorage.setItem(HIDDEN_UNTIL, String(Date.now() + HIDE_FOR_MS))
    setHidden(true)
  }

  return (
    <aside aria-label={t('appPromo.title')} className="border-b border-brand-100 bg-brand-50">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2">
        <img src={icon} alt="" className="size-10 shrink-0 rounded-xl" width={40} height={40} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-stone-900">{t('appPromo.title')}</p>
          <p className="text-xs text-stone-600">{t('appPromo.text')}</p>
        </div>
        <AppBadges platform={platform} small />
        <button
          type="button"
          onClick={close}
          aria-label={t('appPromo.close')}
          className="grid size-8 shrink-0 place-items-center rounded-full text-lg text-stone-500 hover:bg-white"
        >
          ×
        </button>
      </div>
    </aside>
  )
}
