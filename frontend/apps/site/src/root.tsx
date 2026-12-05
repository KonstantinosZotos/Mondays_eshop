import '@fontsource/fira-sans-extra-condensed/700.css'
import '@fontsource/fira-sans-extra-condensed/800.css'
import '@fontsource/fira-sans-extra-condensed/900.css'
import '@fontsource/noto-serif-display/500.css'
import '@fontsource/noto-serif-display/400-italic.css'
import '@fontsource/noto-serif-display/500-italic.css'
import '@fontsource-variable/manrope'
import './styles/site.css'

import { type ReactNode, useEffect } from 'react'
import {
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
  useRouteError,
} from 'react-router'

import { Contours } from './components/Contours'
import { CookieBanner } from './components/CookieBanner'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { getLenis, ScrollTrigger, startSmoothScroll } from './effects/motion'
import { applyConsent, readConsent } from './lib/consent'
import { langOf } from './lib/paths'
import { oldSiteTarget } from './lib/redirects'
import { ORDER_URL } from './lib/site'
import { useLang } from './lib/useLang'

/** The HTML around every page. */
export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return (
    <html lang={langOf(pathname)}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#86bc55" />
        <link rel="icon" href="/favicon.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <Meta />
        <Links />
      </head>
      <body data-theme="cream">
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

export default function App() {
  const { pathname } = useLocation()
  useEffect(() => startSmoothScroll(), [])
  useEffect(() => {
    const consent = readConsent() // the visitor's earlier choice, if any
    if (consent) applyConsent(consent)
  }, [])
  // A new page starts at the top, and its scroll animations measure again.
  useEffect(() => {
    getLenis()?.scrollTo(0, { immediate: true })
    ScrollTrigger.refresh()
  }, [pathname])

  return (
    <>
      <Contours />
      <Header />
      <Outlet />
      <Footer />
      <CookieBanner />
    </>
  )
}

/** Unknown addresses (and errors): a friendly page instead of a blank one. */
export function ErrorBoundary() {
  const error = useRouteError()
  const { lang, to } = useLang()
  const { pathname } = useLocation()
  const notFound = isRouteErrorResponse(error) && error.status === 404
  // An address of the old site: normally the web server redirects it; this
  // covers a server without those rules.
  const target = notFound ? oldSiteTarget(pathname, ORDER_URL) : null
  useEffect(() => {
    if (target && target !== 'gone') window.location.replace(target)
  }, [target])
  const text = {
    el: { title: notFound ? 'Η ΣΕΛΙΔΑ ΔΕΝ ΒΡΕΘΗΚΕ' : 'ΚΑΤΙ ΠΗΓΕ ΣΤΡΑΒΑ', back: 'ΣΤΗΝ ΑΡΧΙΚΗ →' },
    en: { title: notFound ? 'PAGE NOT FOUND' : 'SOMETHING WENT WRONG', back: 'TO THE HOME PAGE →' },
  }[lang]
  return (
    <>
      <Contours />
      <Header />
      <main className="not-found" data-theme="cream">
        <h1>{text.title}</h1>
        <Link className="pill pill-dark pill-big" to={to('')}>
          {text.back}
        </Link>
      </main>
    </>
  )
}
