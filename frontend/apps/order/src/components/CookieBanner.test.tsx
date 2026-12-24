import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Order } from '@mondays/api'

/**
 * The analytics IDs are read when the module loads, so each test sets them,
 * then loads the banner fresh.
 */
async function load({ ga = 'G-TEST' } = {}) {
  vi.stubEnv('VITE_GA_ID', ga)
  vi.stubEnv('VITE_GOOGLE_ADS_ID', '')
  vi.resetModules()
  const { CookieBanner } = await import('./CookieBanner')
  const consent = await import('../lib/consent')
  return { CookieBanner, ...consent }
}

/** The choice as mondayscafe.gr saves it: the cookie both sites share. */
function choiceFromTheWebsite(analytics: boolean) {
  const saved = { analytics, marketing: false, version: 1, savedAt: Date.now() }
  document.cookie = `mondays-consent=${encodeURIComponent(JSON.stringify(saved))}; path=/`
}

const googleScript = () => document.head.querySelector('script[src*="googletagmanager"]')
const sentEvents = () =>
  (window.dataLayer ?? [])
    .map((args) => Array.from(args as IArguments))
    .filter(([kind]) => kind === 'event')

beforeEach(async () => {
  document.cookie = 'mondays-consent=; max-age=0; path=/'
  document.head.innerHTML = ''
  delete window.gtag
  delete window.dataLayer
  await i18n.changeLanguage('el')
})
afterEach(() => vi.unstubAllEnvs())

describe('cookies on the ordering site', () => {
  it('asks with the same banner as the website, and loads Google only after "accept"', async () => {
    const user = userEvent.setup()
    const { CookieBanner } = await load()
    render(<CookieBanner />)

    expect(screen.getByRole('dialog', { name: 'Cookies' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Περισσότερα' })).toHaveAttribute(
      'href',
      expect.stringContaining('/legal/cookies'),
    )
    expect(googleScript()).toBeNull()

    await user.click(screen.getByRole('button', { name: 'ΑΠΟΔΟΧΗ ΟΛΩΝ' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(googleScript()).toHaveAttribute(
      'src',
      'https://www.googletagmanager.com/gtag/js?id=G-TEST',
    )
    expect(document.cookie).toContain('mondays-consent=')
  })

  it('doesn’t ask again when the visitor already chose on mondayscafe.gr', async () => {
    choiceFromTheWebsite(false)
    const { CookieBanner } = await load()
    render(<CookieBanner />)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('sends the order to Analytics only when statistics were accepted', async () => {
    const order = {
      number: '100245',
      currency: 'EUR',
      total: '7.30',
      delivery_fee: '1.00',
      fulfilment: 'delivery',
      store: { slug: 'mondays-kallithea' },
      items: [{ product_id: 7, product_name: 'Freddo Espresso', unit_price: '3.15', quantity: 2 }],
    } as unknown as Order

    const refused = await load()
    choiceFromTheWebsite(false)
    refused.consent.applyConsent(refused.consent.readConsent()!)
    refused.trackPurchase(order)
    expect(window.dataLayer).toBeUndefined() // nothing from Google at all

    const accepted = await load()
    choiceFromTheWebsite(true)
    accepted.consent.applyConsent(accepted.consent.readConsent()!)
    accepted.trackPurchase(order)
    expect(sentEvents()).toEqual([
      [
        'event',
        'purchase',
        {
          transaction_id: '100245',
          currency: 'EUR',
          value: 7.3,
          shipping: 1,
          affiliation: 'mondays-kallithea',
          fulfilment: 'delivery',
          items: [{ item_id: '7', item_name: 'Freddo Espresso', price: 3.15, quantity: 2 }],
        },
      ],
    ])
  })

  it('isn’t shown when the build has no analytics', async () => {
    const { CookieBanner } = await load({ ga: '' })
    render(<CookieBanner />)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
