/**
 * Stamp cards at checkout: progress, stamps this order adds, and the reward
 * of a full card (applied automatically, with "not now" to keep it).
 */
import type { StampCardInfo } from '@mondays/api'
import { useTranslation } from 'react-i18next'

import { StampDots } from './StampDots'

export function StampCardsBox({
  cards,
  saved,
  onSave,
  money,
}: {
  cards: StampCardInfo[]
  saved: number[]
  onSave: (saved: number[]) => void
  money: (price: string) => string
}) {
  const { t } = useTranslation()
  const keep = (id: number) => onSave([...saved, id])
  const applyNow = (id: number) => onSave(saved.filter((other) => other !== id))

  return (
    <div className="space-y-2">
      {cards.map((card) =>
        card.stamps === null ? (
          card.will_earn > 0 && (
            <p key={card.program_id} className="text-sm text-stone-600">
              {t('stamps.loginToCollect', { count: card.will_earn, name: card.name })}
            </p>
          )
        ) : (
          <section
            key={card.program_id}
            aria-label={card.name}
            className="space-y-1.5 rounded-xl bg-brand-50 p-3 text-sm text-brand-900 ring-1 ring-brand-200"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{card.name}</span>
              <StampDots
                // With the reward used now, the card starts again from what's left over.
                stamps={
                  card.reward === 'applied' ? card.stamps - card.stamps_required : card.stamps
                }
                upcoming={card.will_earn}
                required={card.stamps_required}
                small
              />
            </div>
            {card.reward === 'applied' && (
              <p className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                <span>
                  🎁 {t('stamps.applied', { product: card.reward_product })}{' '}
                  {card.reward_amount && `(−${money(card.reward_amount)})`}
                </span>
                <button
                  type="button"
                  onClick={() => keep(card.program_id)}
                  className="font-normal underline"
                >
                  {t('stamps.notNow')}
                </button>
              </p>
            )}
            {card.reward === 'saved' && (
              <p className="flex flex-wrap items-center justify-between gap-2">
                <span>{t('stamps.saved', { product: card.reward_product })}</span>
                <button
                  type="button"
                  onClick={() => applyNow(card.program_id)}
                  className="font-semibold underline"
                >
                  {t('stamps.useNow')}
                </button>
              </p>
            )}
            {card.reward === 'no_item' && <p>{t('stamps.noItem')}</p>}
            {card.reward === 'blocked' && <p>{t('stamps.blocked')}</p>}
            {card.will_earn > 0 && (
              <p className="text-brand-700">{t('stamps.willEarn', { count: card.will_earn })}</p>
            )}
          </section>
        ),
      )}
    </div>
  )
}
