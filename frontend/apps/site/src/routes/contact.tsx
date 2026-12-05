import { useRef } from 'react'

import { InquiryForm } from '../components/InquiryForm'
import { PageHero } from '../components/PageHero'
import { Rich } from '../components/Rich'
import { StoreList } from '../components/StoreList'
import { contact } from '../content/contact'
import { loadStores } from '../lib/data.server'
import { langOfRequest } from '../lib/paths'
import { pageMeta } from '../lib/seo'
import { CONTACT } from '../lib/site'
import { useLiveStores } from '../lib/useLiveStores'
import { usePageMotion } from '../lib/usePageMotion'
import type { Route } from './+types/contact'

export async function loader({ request }: Route.LoaderArgs) {
  const lang = langOfRequest(request)
  return { lang, stores: await loadStores(lang) }
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const t = contact[loaderData.lang]
  return pageMeta({ title: t.title, description: t.description, pathname: location.pathname })
}

export default function ContactPage({ loaderData }: Route.ComponentProps) {
  const { lang } = loaderData
  const t = contact[lang]
  const stores = useLiveStores(loaderData.stores, lang)
  const root = useRef<HTMLElement>(null)
  usePageMotion(root)
  return (
    <main ref={root}>
      <PageHero label={t.label} title={t.heroTitle} intro={t.intro} />
      <section className="contact-ways" data-theme="cream">
        <div>
          <h2 className="label">{t.email}</h2>
          <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
        </div>
        <div>
          <h2 className="label">{t.phone}</h2>
          <a href={`tel:${CONTACT.phone}`}>{CONTACT.phoneText}</a>
        </div>
        <div>
          <h2 className="label">{t.social}</h2>
          <p className="contact-social">
            <a href={CONTACT.instagram} target="_blank" rel="noopener noreferrer">
              Instagram
            </a>
            <a href={CONTACT.facebook} target="_blank" rel="noopener noreferrer">
              Facebook
            </a>
            <a href={CONTACT.youtube} target="_blank" rel="noopener noreferrer">
              YouTube
            </a>
          </p>
        </div>
      </section>
      <section className="split form-section" id="message" data-theme="latte">
        <div>
          <p className="label">{t.form.label}</p>
          <h2 data-rise>
            <Rich text={t.form.title[0]} />
            <br />
            <Rich text={t.form.title[1]} />
          </h2>
          <p className="split-text">{t.form.text}</p>
        </div>
        <InquiryForm kind="contact" lang={lang} />
      </section>
      <StoreList stores={stores} lang={lang} />
    </main>
  )
}
