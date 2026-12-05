import type { LoyaltyInfo } from '@mondays/api'
import { formatPrice, toCents } from '@mondays/web'

import { fill, home, ordinal } from '../content/home'
import type { Lang } from './paths'

/**
 * How the loyalty schemes set in admin read on the site, so the home page and
 * the rewards page say the same thing.
 */
export function rewardTitle(loyalty: LoyaltyInfo, lang: Lang): string[] {
  const t = home[lang].rewards
  const card = loyalty.stamp_cards[0]
  // a full card (e.g. 6 stamps) makes the next coffee free: the 7th
  return card
    ? t.title.map((line) => fill(line, { free: ordinal(card.stamps_required + 1, lang) }))
    : t.pointsTitle
}

/**
 * "1 σφραγίδα για κάθε...", "10 πόντοι: Κάθε καφές", "70 πόντοι = 2,00 € έκπτωση"...
 * stamps: false leaves the stamp card out (a page that explains it apart).
 */
export function rewardFacts(loyalty: LoyaltyInfo, lang: Lang, { stamps = true } = {}): string[] {
  const t = home[lang].rewards
  const card = loyalty.stamp_cards[0]
  const program = loyalty.program
  const money = (value: string) => formatPrice(toCents(value), 'EUR', lang)
  return [
    stamps &&
      card &&
      fill(t.stamps, { perItem: card.stamps_per_item, earnWith: card.earn_with.join(', ') }),
    ...(program?.item_rules.map((rule) =>
      fill(t.pointsRule, { points: rule.points_per_item, rule: rule.name }),
    ) ?? []),
    program &&
      Number(program.points_per_euro) > 0 &&
      fill(t.pointsPerEuro, { points: Number(program.points_per_euro) }),
    program &&
      fill(t.pointsReward, { points: program.reward_points, value: money(program.reward_value) }),
    program &&
      program.welcome_bonus_points > 0 &&
      fill(t.welcome, { points: program.welcome_bonus_points }),
  ].filter((fact): fact is string => Boolean(fact))
}

/** Whether any scheme is running (otherwise the site promises nothing). */
export const hasRewards = (loyalty: LoyaltyInfo) =>
  Boolean(loyalty.stamp_cards[0] || loyalty.program)
