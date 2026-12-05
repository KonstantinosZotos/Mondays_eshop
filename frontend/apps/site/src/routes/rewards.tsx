import { useRef } from 'react'

import { PageHero } from '../components/PageHero'
import { Rich } from '../components/Rich'
import { StampCard } from '../components/StampCard'
import { fill } from '../content/home'
import { rewards } from '../content/rewards'
import { loadLoyalty } from '../lib/data.server'
import { hasRewards, rewardFacts, rewardTitle } from '../lib/loyalty'
import { langOfRequest } from '../lib/paths'
import { pageMeta } from '../lib/seo'
import { orderUrl } from '../lib/site'
import { usePageMotion } from '../lib/usePageMotion'
import type { Route } from './+types/rewards'

export async function loader({ request }: Route.LoaderArgs) {
  const lang = langOfRequest(request)
  return { lang, loyalty: await loadLoyalty(lang) }
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const t = rewards[loaderData.lang]
  return pageMeta({ title: t.title, description: t.description, pathname: location.pathname })
}

export default function RewardsPage({ loaderData }: Route.ComponentProps) {
  const { lang, loyalty } = loaderData
  const t = rewards[lang]
  const root = useRef<HTMLElement>(null)
  usePageMotion(root)
  const card = loyalty.stamp_cards[0]
  const program = loyalty.program
  const title = rewardTitle(loyalty, lang)

  if (!hasRewards(loyalty)) {
    return (
      <main ref={root}>
        <PageHero label={t.label} title={['MONDAY’S', '*REWARDS*']} intro={t.none} />
      </main>
    )
  }

  return (
    <main ref={root}>
      <PageHero label={t.label} title={[title[0], title[1]]} intro={t.intro} />

      <section className="steps" data-theme="espresso">
        <p className="label">{t.stepsLabel}</p>
        <ol>
          {t.steps.map((step, i) => (
            <li key={step.title}>
              <span className="step-number">{i + 1}</span>
              <h2>{step.title}</h2>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {card && (
        <section className="rewards" data-theme="green">
          <p className="label">{t.stampsLabel}</p>
          <StampCard stamps={card.stamps_required} lang={lang} />
          <div className="rewards-foot">
            <p>
              {fill(t.stampsHow, {
                stamps: card.stamps_required,
                rewards: card.rewards.join(', '),
              })}
            </p>
          </div>
        </section>
      )}

      {program && (
        <section className="points" data-theme="cream">
          <p className="label">{t.pointsLabel}</p>
          <h2 data-rise>
            <Rich text={t.pointsTitle[0]} />
            <br />
            <Rich text={t.pointsTitle[1]} />
          </h2>
          <ul className="facts">
            {rewardFacts(loyalty, lang, { stamps: false }).map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
          <p className="muted-text">
            {t.pointsHow}
            {program.expire_after_inactive_months
              ? ` ${fill(t.expiry, { months: program.expire_after_inactive_months })}`
              : ''}
          </p>
        </section>
      )}

      <section className="closing" data-theme="green">
        <p className="closing-text">{t.account}</p>
        <div className="closing-actions">
          <a className="pill pill-dark pill-big" href={orderUrl({ page: 'account/signup' })}>
            {t.signup}
          </a>
          <a className="pill pill-big" href={orderUrl({ page: 'account' })}>
            {t.myAccount}
          </a>
        </div>
      </section>
    </main>
  )
}
