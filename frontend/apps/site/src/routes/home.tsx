import type { LoyaltyInfo } from '@mondays/api'
import { formatPrice, toCents } from '@mondays/web'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router'

import beetroot from '../assets/images/beetroot-love.jpg'
import pour from '../assets/images/espresso-pour.jpg'
import bars from '../assets/images/raw-bars.jpg'
import freddo from '../assets/images/freddo-espresso.jpg'
import fruit from '../assets/images/fresh-fruit.jpg'
import green from '../assets/images/green-island.jpg'
import smoothies from '../assets/images/smoothies.jpg'
import inside from '../assets/images/store-inside.jpg'
import { Hero } from '../components/home/Hero'
import { ArrowUpRight } from '../components/ArrowUpRight'
import { Rich } from '../components/Rich'
import { StampCard } from '../components/StampCard'
import { StoreList } from '../components/StoreList'
import { fill, home } from '../content/home'
import { homeMotion } from '../effects/homeMotion'
import { scrollScene } from '../effects/motion'
import { type PopularProduct, loadLoyalty, loadPopular, loadStores } from '../lib/data.server'
import { hasRewards, rewardFacts, rewardTitle } from '../lib/loyalty'
import { type Lang, langOfRequest, localizedPath } from '../lib/paths'
import { organizationData, pageMeta } from '../lib/seo'
import { orderUrl } from '../lib/site'
import { caps } from '../lib/stores'
import { useLiveStores } from '../lib/useLiveStores'
import type { Route } from './+types/home'

/** Runs while the site is built: the page's data goes into its HTML. */
export async function loader({ request }: Route.LoaderArgs) {
  const lang = langOfRequest(request)
  const stores = await loadStores(lang)
  const [popular, loyalty] = await Promise.all([loadPopular(lang, stores), loadLoyalty(lang)])
  return { lang, stores, popular, loyalty }
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const t = home[loaderData.lang]
  return pageMeta({
    title: t.title,
    description: fill(t.description, { stores: loaderData.stores.length }),
    pathname: location.pathname,
  })
}

export default function HomePage({ loaderData }: Route.ComponentProps) {
  const { lang, popular, loyalty } = loaderData
  const stores = useLiveStores(loaderData.stores, lang)
  const root = useRef<HTMLElement>(null)
  useEffect(
    () =>
      root.current
        ? scrollScene(root.current, (reduce) => homeMotion(root.current!, reduce))
        : undefined,
    [],
  )

  return (
    <main ref={root}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: organizationData() }} />
      {/* Ordering first: order online, rewards, the stores; then the story. */}
      <Hero />
      <OrderSection lang={lang} storeCount={stores.length} />
      <Rewards lang={lang} loyalty={loyalty} />
      <StoreList lang={lang} stores={stores} />
      <Intro lang={lang} />
      <Manifesto lang={lang} />
      <Collage lang={lang} />
      <Favourites lang={lang} products={popular} />
      <Franchise lang={lang} />
    </main>
  )
}

// --- Sections -------------------------------------------------------------------------

function OrderSection({ lang, storeCount }: { lang: Lang; storeCount: number }) {
  const t = home[lang].order
  return (
    <section className="order" data-theme="cream">
      <p className="label">{fill(t.label, { stores: storeCount })}</p>
      <a className="order-title" href={orderUrl()} data-rise>
        <Rich text={t.title} /> <ArrowUpRight />
      </a>
      <div className="order-ways">
        <a className="pill pill-dark pill-big" href={orderUrl({ tab: 'pickup' })}>
          {t.pickup}
        </a>
        <a className="pill pill-big" href={orderUrl({ tab: 'delivery' })}>
          {t.delivery}
        </a>
      </div>
    </section>
  )
}

function Intro({ lang }: { lang: Lang }) {
  const t = home[lang].intro
  return (
    <section className="intro" data-theme="espresso">
      <p className="label">{t.label}</p>
      <Marquee text={t.marqueeOne} direction={-1} />
      <figure className="pour">
        <img src={pour} alt={t.photoAlt} loading="lazy" />
        <p className="scribble" aria-hidden="true">
          happy
          <br />
          start!
        </p>
      </figure>
      <Marquee text={t.marqueeTwo} direction={1} />
    </section>
  )
}

/** Giant text running sideways; the text is there twice so the loop has no gap. */
function Marquee({ text, direction }: { text: string; direction: 1 | -1 }) {
  const content = (
    <>
      <Rich text={text} /> ✦ <Rich text={text} /> ✦&nbsp;
    </>
  )
  return (
    <div className="marquee" data-direction={direction}>
      <div className="marquee-track">
        <span>{content}</span>
        <span aria-hidden="true">{content}</span>
      </div>
    </div>
  )
}

function Manifesto({ lang }: { lang: Lang }) {
  const t = home[lang].manifesto
  return (
    <section className="manifesto" data-theme="espresso">
      <p className="label">{t.label}</p>
      <p className="manifesto-text">
        <Rich text={t.text} words />
      </p>
    </section>
  )
}

function Collage({ lang }: { lang: Lang }) {
  const t = home[lang].collage
  const photo = (className: string, speed: number, src: string, caption: string) => (
    <figure className={className} data-speed={speed}>
      <figcaption>{caption}</figcaption>
      <img src={src} alt="" loading="lazy" />
    </figure>
  )
  return (
    <section className="collage" data-theme="latte">
      {photo('c1', 0.6, freddo, t.freddo)}
      <blockquote className="q1">
        <Rich text={t.quoteOne} />
      </blockquote>
      {photo('c2', 1.2, inside, t.place)}
      {photo('c3', 0.3, green, t.green)}
      {photo('c4', 0.9, fruit, t.fruit)}
      {photo('c5', 0.5, beetroot, t.beetroot)}
      <blockquote className="q2">
        <Rich text={t.quoteTwo} />
      </blockquote>
      {photo('c6', 1.4, bars, t.bars)}
      {photo('c7', 0.8, smoothies, t.smoothies)}
      <Link className="pill pill-dark collage-more" to={localizedPath('gallery', lang)}>
        {t.more}
      </Link>
    </section>
  )
}

function Favourites({ lang, products }: { lang: Lang; products: PopularProduct[] }) {
  const t = home[lang].favourites
  const money = (price: string) => formatPrice(toCents(price), 'EUR', lang)
  return (
    <section className="favourites" id="favourites" data-theme="espresso">
      <div className="fav-head">
        <h2 data-rise>
          {t.title[0]}
          <br />
          <Rich text={t.title[1]} />
        </h2>
        <p>{t.text}</p>
      </div>
      <div className="fav-track">
        {products.map((product) => (
          <a className="fav" key={product.id} href={orderUrl()}>
            <img src={product.image ?? ''} alt="" loading="lazy" />
            <div className="meta">
              <span>{caps(product.category)}</span>
              <b>{money(product.price)}</b>
            </div>
            <h3>{product.name}</h3>
            {product.description && <p>{product.description}</p>}
          </a>
        ))}
      </div>
    </section>
  )
}

function Rewards({ lang, loyalty }: { lang: Lang; loyalty: LoyaltyInfo }) {
  const t = home[lang].rewards
  if (!hasRewards(loyalty)) return null // no scheme active: nothing to promise
  const title = rewardTitle(loyalty, lang)
  const card = loyalty.stamp_cards[0]
  return (
    <section className="rewards" id="rewards" data-theme="green">
      <p className="label">{t.label}</p>
      <h2 data-rise>
        {title[0]}
        <br />
        <Rich text={title[1]} />
      </h2>
      {card && <StampCard stamps={card.stamps_required} lang={lang} />}
      <div className="rewards-foot">
        <p>{rewardFacts(loyalty, lang).join(' · ')}</p>
        <div className="rewards-actions">
          <Link className="pill" to={localizedPath('rewards', lang)}>
            {t.howItWorks}
          </Link>
          <a className="pill pill-dark" href={orderUrl({ page: 'account/signup' })}>
            {t.signup}
          </a>
        </div>
      </div>
    </section>
  )
}

function Franchise({ lang }: { lang: Lang }) {
  const t = home[lang].franchise
  return (
    <section className="franchise" id="franchise" data-theme="cream">
      <h2 data-rise>
        {t.title}
        <br />
        <Rich text={t.accent} />
      </h2>
      <div>
        <p>{t.text}</p>
        <Link className="pill pill-dark" to={localizedPath('franchise', lang)}>
          {t.cta}
        </Link>
      </div>
    </section>
  )
}
