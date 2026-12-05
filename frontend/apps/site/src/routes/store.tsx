import type { Store } from '@mondays/api'
import { useRef, useSyncExternalStore } from 'react'
import { data, Link } from 'react-router'

import storefront from '../assets/images/storefront-hero.jpg'
import { ArrowUpRight } from '../components/ArrowUpRight'
import { fill } from '../content/home'
import { storesText } from '../content/stores'
import { loadStores } from '../lib/data.server'
import { langOfRequest, localizedPath } from '../lib/paths'
import { pageMeta } from '../lib/seo'
import { orderUrl, SITE_URL } from '../lib/site'
import {
  directionsUrl,
  phoneText,
  placeName,
  shortName,
  storeStatus,
  todayInAthens,
  weeklyHours,
} from '../lib/stores'
import { useLiveStores } from '../lib/useLiveStores'
import { usePageMotion } from '../lib/usePageMotion'
import type { Route } from './+types/store'

export async function loader({ request, params }: Route.LoaderArgs) {
  const lang = langOfRequest(request)
  const stores = await loadStores(lang)
  if (!stores.some((store) => store.slug === params.slug))
    throw data('Store not found', { status: 404 })
  return { lang, slug: params.slug, stores }
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const t = storesText[loaderData.lang].store
  const store = loaderData.stores.find((s) => s.slug === loaderData.slug)!
  const values = { name: placeName(store), address: store.address, phone: phoneText(store.phone) }
  return pageMeta({
    title: fill(t.title, values),
    description: fill(t.description, values),
    pathname: location.pathname,
  })
}

export default function StorePage({ loaderData }: Route.ComponentProps) {
  const { lang, slug } = loaderData
  const t = storesText[lang]
  const stores = useLiveStores(loaderData.stores, lang)
  const store = stores.find((s) => s.slug === slug)!
  const others = stores.filter((s) => s.slug !== slug)
  const now = storeStatus(store, lang)
  const root = useRef<HTMLElement>(null)
  usePageMotion(root)
  // Today is only known in the browser (the page was built on another day):
  // -1 in the built HTML, the real day once React runs in the browser.
  const today = useSyncExternalStore(noSubscription, todayInAthens, () => -1)

  return (
    <main ref={root}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: structuredData(store, lang) }}
      />
      <section className="page-hero store-hero" data-theme="cream">
        <p className="label">{t.store.label}</p>
        <h1 data-rise>{shortName(store)}</h1>
        <p className={`store-status status${now.open ? ' open' : ''}`}>{now.text}</p>
        <div className="store-actions">
          <a className="pill pill-dark pill-big" href={orderUrl({ store: store.slug })}>
            {t.store.orderHere}
          </a>
          <a
            className="pill pill-big"
            href={directionsUrl(store)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t.directions} <ArrowUpRight />
          </a>
        </div>
      </section>

      <section className="store-facts" data-theme="cream">
        <div>
          <h2 className="label">{t.store.contact}</h2>
          <p className="store-address">{store.address}</p>
          <a className="store-phone" href={`tel:${store.phone}`}>
            {phoneText(store.phone)}
          </a>
          <p className="muted-text">
            {t.store.offers}:{' '}
            {[store.offers_pickup && t.pickup, store.offers_delivery && t.delivery]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div>
          <h2 className="label">{t.store.hours}</h2>
          <table className="hours">
            <tbody>
              {weeklyHours(store).map((spans, day) => (
                <tr key={day} aria-current={day === today ? 'date' : undefined}>
                  <th scope="row">
                    {t.days[day]}
                    {day === today && <span className="today"> · {t.store.today}</span>}
                  </th>
                  <td>{spans.length ? spans.join(', ') : t.closedDay}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <img className="store-photo" src={storefront} alt="" loading="lazy" />
      </section>

      {others.length > 0 && (
        <section className="other-stores" data-theme="espresso">
          <p className="label">{t.store.others}</p>
          <ul>
            {others.map((other) => (
              <li key={other.slug}>
                <Link to={localizedPath(`stores/${other.slug}`, lang)}>{shortName(other)} →</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}

const noSubscription = () => () => {} // the day doesn't change while the page is open (near enough)

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/**
 * The store described for search engines (schema.org): a café with its
 * address, location, phone and hours. Google uses it for the map and hours
 * shown in search results.
 */
function structuredData(store: Store, lang: 'el' | 'en'): string {
  const path = localizedPath(`stores/${store.slug}`, lang)
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'CafeOrCoffeeShop',
    name: store.name,
    url: `${SITE_URL}${path}`,
    image: `${SITE_URL}/og-image.jpg`,
    telephone: store.phone,
    address: { '@type': 'PostalAddress', streetAddress: store.address, addressCountry: 'GR' },
    geo: { '@type': 'GeoCoordinates', latitude: store.latitude, longitude: store.longitude },
    servesCuisine: ['Coffee', 'Juices', 'Healthy snacks'],
    openingHoursSpecification: store.opening_hours.map((span) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: DAYS[span.weekday],
      opens: span.opens_at.slice(0, 5),
      closes: span.closes_at.slice(0, 5),
    })),
  }).replace(/</g, '\\u003c') // never close the <script> early
}
