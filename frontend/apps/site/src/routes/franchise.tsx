import { useRef } from 'react'

import barista from '../assets/images/barista.jpg'
import inside from '../assets/images/store-inside.jpg'
import { PageHero } from '../components/PageHero'
import { Rich } from '../components/Rich'
import { franchise } from '../content/franchise'
import { langOfRequest } from '../lib/paths'
import { pageMeta } from '../lib/seo'
import { CONTACT } from '../lib/site'
import { usePageMotion } from '../lib/usePageMotion'
import type { Route } from './+types/franchise'

export function loader({ request }: Route.LoaderArgs) {
  return { lang: langOfRequest(request) }
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const t = franchise[loaderData.lang]
  return pageMeta({ title: t.title, description: t.description, pathname: location.pathname })
}

export default function FranchisePage({ loaderData }: Route.ComponentProps) {
  const t = franchise[loaderData.lang]
  const root = useRef<HTMLElement>(null)
  usePageMotion(root)
  const mail = `mailto:${CONTACT.email}?subject=${encodeURIComponent(t.interest.subject)}`

  return (
    <main ref={root}>
      <PageHero label={t.label} title={t.heroTitle} intro={t.intro}>
        <img className="page-hero-photo" src={inside} alt="" />
      </PageHero>

      <section className="statement" data-theme="espresso">
        <p className="label">{t.vision.label}</p>
        <p className="statement-text">{t.vision.text}</p>
      </section>

      <section className="split" data-theme="cream">
        <div>
          <p className="label">{t.strategy.label}</p>
          <h2 data-rise>
            <Rich text={t.strategy.title[0]} />
            <br />
            <Rich text={t.strategy.title[1]} />
          </h2>
        </div>
        <div className="split-text">
          {t.strategy.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      </section>

      <section className="benefits" data-theme="green">
        <p className="label">{t.benefits.label}</p>
        <ol>
          {t.benefits.items.map((item, i) => (
            <li key={item}>
              <span>{String(i + 1).padStart(2, '0')}</span>
              {item}
            </li>
          ))}
        </ol>
      </section>

      <section className="split interest" id="interest" data-theme="cream">
        <img src={barista} alt="" loading="lazy" />
        <div>
          <p className="label">{t.interest.label}</p>
          <h2 data-rise>
            <Rich text={t.interest.title[0]} />
            <br />
            <Rich text={t.interest.title[1]} />
          </h2>
          <p className="split-text">{t.interest.text}</p>
          <a className="pill pill-dark pill-big" href={mail}>
            {t.interest.email}
          </a>
          <p className="muted-text">
            {t.interest.or} <a href={`tel:${CONTACT.phone}`}>{CONTACT.phoneText}</a>
          </p>
        </div>
      </section>
    </main>
  )
}
