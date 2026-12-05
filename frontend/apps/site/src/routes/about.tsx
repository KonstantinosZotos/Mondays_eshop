import { useRef } from 'react'

import barista from '../assets/images/barista.jpg'
import pour from '../assets/images/espresso-pour.jpg'
import freddo from '../assets/images/freddo-espresso.jpg'
import { PageHero } from '../components/PageHero'
import { Rich } from '../components/Rich'
import { about } from '../content/about'
import { langOfRequest } from '../lib/paths'
import { pageMeta } from '../lib/seo'
import { orderUrl } from '../lib/site'
import { usePageMotion } from '../lib/usePageMotion'
import type { Route } from './+types/about'

export function loader({ request }: Route.LoaderArgs) {
  return { lang: langOfRequest(request) }
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const t = about[loaderData.lang]
  return pageMeta({ title: t.title, description: t.description, pathname: location.pathname })
}

export default function AboutPage({ loaderData }: Route.ComponentProps) {
  const t = about[loaderData.lang]
  const root = useRef<HTMLElement>(null)
  usePageMotion(root)
  const photos = [pour, freddo]

  return (
    <main ref={root}>
      <PageHero label={t.hero.label} title={t.hero.title} intro={t.hero.intro}>
        <img className="page-hero-photo" src={barista} alt="" />
      </PageHero>

      <section className="statement" data-theme="espresso">
        <p className="label">{t.philosophy.label}</p>
        <p className="statement-text">{t.philosophy.text}</p>
      </section>

      <section className="blends" data-theme="cream">
        <p className="label">{t.blends.label}</p>
        <h2 data-rise>
          <Rich text={t.blends.title[0]} />
          <br />
          <Rich text={t.blends.title[1]} />
        </h2>
        <div className="blend-list">
          {t.blends.items.map((blend, i) => (
            <article className="blend" key={blend.name}>
              <img src={photos[i]} alt="" loading="lazy" />
              <h3>{blend.name}</h3>
              <p>{blend.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="closing" data-theme="green">
        <p className="closing-line" data-rise>
          <Rich text={t.closing.line} />
        </p>
        <p className="closing-text">{t.closing.text}</p>
        <a className="pill pill-dark pill-big" href={orderUrl()}>
          {t.closing.cta}
        </a>
      </section>
    </main>
  )
}
