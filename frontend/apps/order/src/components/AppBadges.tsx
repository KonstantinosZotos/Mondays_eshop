/**
 * "Get it on Google Play" / "Download on the App Store": the store that suits
 * the visitor's phone, or every published store on a computer.
 */
import { APP_LINKS, type AppPlatform, badgesFor, visitorPlatform } from '@mondays/web'

import appStore from '../assets/badges/app-store.svg'
import googlePlay from '../assets/badges/google-play.png'

const BADGES: Record<AppPlatform, { src: string; alt: string; width: number }> = {
  // Official artwork (English, as both stores allow everywhere), shown 40 px high.
  ios: { src: appStore, alt: 'Download on the App Store', width: 120 },
  android: { src: googlePlay, alt: 'Get it on Google Play', width: 132 },
}

export function AppBadges({
  platform = visitorPlatform(),
  small = false,
}: {
  platform?: AppPlatform | null
  small?: boolean // 32 px high, for the bar at the top
}) {
  const badges = badgesFor(platform)
  if (badges.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      {badges.map((store) => (
        <a key={store} href={APP_LINKS[store]} target="_blank" rel="noopener noreferrer">
          <img
            src={BADGES[store].src}
            alt={BADGES[store].alt}
            height={40}
            width={BADGES[store].width}
            className={small ? 'h-8 w-auto' : 'h-10 w-auto'}
          />
        </a>
      ))}
    </div>
  )
}
