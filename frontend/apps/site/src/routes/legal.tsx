import { useRef } from 'react'
import { Link } from 'react-router'

import { CookieList } from '../components/CookieList'
import { LegalText } from '../components/LegalText'
import { legal, type LegalDocument, legalDocuments } from '../content/legal'
import { langOfRequest, localizedPath } from '../lib/paths'
import { pageMeta } from '../lib/seo'
import { usePageMotion } from '../lib/usePageMotion'
import type { Route } from './+types/legal'

/** One file for the three documents: the last part of the address says which. */
export function loader({ request }: Route.LoaderArgs) {
  const path = new URL(request.url).pathname.replace(/\.data$/, '')
  const document = path.split('/').pop() as LegalDocument
  return { lang: langOfRequest(request), document }
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const t = legal[loaderData.lang]
  return pageMeta({
    title: t[loaderData.document].meta,
    description: t.description,
    pathname: location.pathname,
  })
}

export default function LegalPage({ loaderData }: Route.ComponentProps) {
  const { lang, document } = loaderData
  const t = legal[lang]
  const root = useRef<HTMLElement>(null)
  usePageMotion(root)
  const others = (['terms', 'privacy', 'cookies'] as const).filter((d) => d !== document)

  return (
    <main ref={root}>
      <section className="page-hero legal-hero" data-theme="cream">
        <p className="label">{t.label}</p>
        <h1 data-rise>{t[document].title}</h1>
        {t.onlyGreek && <p className="page-intro">{t.onlyGreek}</p>}
      </section>
      <section className="legal" data-theme="cream">
        <article lang="el">
          <LegalText markdown={legalDocuments[document]} />
        </article>
        {document === 'cookies' && <CookieList lang={lang} />}
        <nav className="legal-others" aria-label={t.label}>
          {others.map((other) => (
            <Link key={other} to={localizedPath(`legal/${other}`, lang)}>
              {t[other].title} →
            </Link>
          ))}
        </nav>
      </section>
    </main>
  )
}
