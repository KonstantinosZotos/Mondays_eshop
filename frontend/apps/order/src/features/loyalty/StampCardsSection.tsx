/** "My stamp cards" on the account page. */
import { formatDate } from '@mondays/web'
import { useTranslation } from 'react-i18next'

import { useMyPoints } from './queries'
import { StampDots } from './StampDots'

export function StampCardsSection({
  Section,
}: {
  Section: (props: { title: string; children: React.ReactNode }) => React.ReactNode
}) {
  const { t, i18n } = useTranslation()
  const data = useMyPoints().data
  if (!data || data.stamp_cards.length === 0) return null

  return (
    <Section title={t('stamps.title')}>
      <ul className="space-y-5">
        {data.stamp_cards.map((card) => {
          const left = card.stamps_required - card.stamps
          return (
            <li key={card.program_id} className="space-y-2">
              <p className="font-semibold">{card.name}</p>
              <StampDots stamps={card.stamps} required={card.stamps_required} />
              <p className="text-sm text-stone-700">
                {left > 0
                  ? t('stamps.left', { count: left, rewards: card.rewards.join(', ') })
                  : t('stamps.full', { rewards: card.rewards.join(', ') })}
              </p>
              {card.expires_on && (
                <p className="text-xs text-stone-500">
                  {t('stamps.expiresOn', { date: formatDate(card.expires_on, i18n.language) })}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </Section>
  )
}
