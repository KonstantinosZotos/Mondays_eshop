import { home } from '../content/home'
import type { Lang } from '../lib/paths'

/** The stamp card: one circle per stamp, then the free one. Stamped in on scroll. */
export function StampCard({ stamps, lang }: { stamps: number; lang: Lang }) {
  return (
    <div className="stamps" aria-hidden="true">
      {Array.from({ length: stamps }, (_, i) => (
        <div className="stamp" data-stamp key={i}>
          {i + 1}
        </div>
      ))}
      <div className="stamp gift">{home[lang].rewards.gift}</div>
    </div>
  )
}
