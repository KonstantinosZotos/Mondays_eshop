/**
 * "Get it on Google Play" / "Download on the App Store". The pages are built
 * ahead of time, so they first show every published store; in the browser the
 * list narrows to the visitor's phone's own store (computers keep both).
 */
import { APP_LINKS, type AppPlatform, badgesFor, visitorPlatform } from '@mondays/web'
import { useSyncExternalStore } from 'react'

import appStore from '../assets/images/badges/app-store.svg'
import googlePlay from '../assets/images/badges/google-play.png'

const BADGES: Record<AppPlatform, { src: string; alt: string; width: number }> = {
  // Official artwork (English, as both stores allow everywhere), shown 40 px high.
  ios: { src: appStore, alt: 'Download on the App Store', width: 120 },
  android: { src: googlePlay, alt: 'Get it on Google Play', width: 132 },
}

export function AppBadges() {
  // The pre-built page has no phone (null: every store); the browser then has its own.
  const platform = useSyncExternalStore(neverChanges, visitorPlatform, () => null)
  const badges = badgesFor(platform)
  if (badges.length === 0) return null
  return (
    <div className="app-badges">
      {badges.map((store) => (
        <a key={store} href={APP_LINKS[store]} target="_blank" rel="noopener noreferrer">
          <img
            src={BADGES[store].src}
            alt={BADGES[store].alt}
            height={40}
            width={BADGES[store].width}
          />
        </a>
      ))}
    </div>
  )
}

/** The phone doesn't change while the page is open: nothing to listen to. */
function neverChanges(): () => void {
  return () => {}
}
