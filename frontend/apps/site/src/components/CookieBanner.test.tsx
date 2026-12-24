import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRoutesStub } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The analytics IDs are read when the module loads, so each test sets them,
 * then loads the banner fresh.
 */
async function renderBanner({ ga = 'G-TEST', ads = '' } = {}) {
  vi.stubEnv('VITE_GA_ID', ga)
  vi.stubEnv('VITE_GOOGLE_ADS_ID', ads)
  vi.resetModules()
  const { CookieBanner } = await import('./CookieBanner')
  const consent = await import('../lib/consent')
  const Stub = createRoutesStub([{ path: '/', Component: CookieBanner }])
  render(<Stub />)
  return consent
}

const googleScript = () => document.head.querySelector('script[src*="googletagmanager"]')

/** The saved choice, from the cookie both sites share. */
function savedChoice() {
  const cookie = document.cookie.split('; ').find((part) => part.startsWith('mondays-consent='))
  return cookie ? JSON.parse(decodeURIComponent(cookie.split('=')[1])) : null
}

beforeEach(() => {
  localStorage.clear()
  document.cookie = 'mondays-consent=; max-age=0; path=/'
  document.head.innerHTML = ''
  delete window.gtag
  delete window.dataLayer
})
afterEach(() => vi.unstubAllEnvs())

describe('the cookie banner', () => {
  it('loads nothing from Google until the visitor accepts', async () => {
    const user = userEvent.setup()
    await renderBanner()

    expect(await screen.findByRole('dialog', { name: 'Cookies' })).toBeInTheDocument()
    expect(googleScript()).toBeNull()

    await user.click(screen.getByRole('button', { name: 'ΑΠΟΔΟΧΗ ΟΛΩΝ' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(googleScript()).toHaveAttribute(
      'src',
      'https://www.googletagmanager.com/gtag/js?id=G-TEST',
    )
    expect(window.dataLayer?.map((args) => Array.from(args as IArguments)[0])).toEqual([
      'consent',
      'js',
      'config',
    ])
    expect(savedChoice()).toMatchObject({ analytics: true })
  })

  it('remembers a refusal and loads nothing', async () => {
    const user = userEvent.setup()
    await renderBanner()

    await user.click(await screen.findByRole('button', { name: 'ΑΠΟΡΡΙΨΗ' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(googleScript()).toBeNull()
    expect(savedChoice()).toMatchObject({ analytics: false, marketing: false })
  })

  it('lets the visitor choose per category, and change it later', async () => {
    const user = userEvent.setup()
    const consent = await renderBanner({ ads: 'AW-TEST' })

    await user.click(await screen.findByRole('button', { name: 'ΡΥΘΜΙΣΕΙΣ' }))
    await user.click(screen.getByRole('checkbox', { name: /Στατιστικά/ }))
    await user.click(screen.getByRole('button', { name: 'ΑΠΟΘΗΚΕΥΣΗ ΕΠΙΛΟΓΩΝ' }))

    expect(consent.readConsent()).toEqual({ analytics: true, marketing: false })

    // the footer's "Cookie settings" opens it again, with the saved choices
    consent.openCookieSettings()
    expect(await screen.findByRole('checkbox', { name: /Στατιστικά/ })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: /Διαφημίσεις/ })).not.toBeChecked()
  })

  it('keeps a choice made before, when it was saved in localStorage, and moves it to the cookie', async () => {
    localStorage.setItem(
      'mondays-consent',
      JSON.stringify({ analytics: true, marketing: false, version: 1, savedAt: Date.now() }),
    )
    await renderBanner()

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(savedChoice()).toMatchObject({ analytics: true, marketing: false })
    expect(localStorage.getItem('mondays-consent')).toBeNull()
  })

  it('isn’t shown when the build has no analytics', async () => {
    await renderBanner({ ga: '' })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
