import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppBadges } from './AppBadges'
import { AppBanner } from './AppBanner'

const ANDROID =
  'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36'
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'
const WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36'

function onA(userAgent: string) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
}

function renderBanner(path = '/') {
  const router = createMemoryRouter([{ path: '*', element: <AppBanner /> }], {
    initialEntries: [path],
  })
  render(<RouterProvider router={router} />)
}

describe('the app banner', () => {
  beforeEach(async () => {
    localStorage.clear()
    await i18n.changeLanguage('en')
  })
  afterEach(() => vi.restoreAllMocks())

  it("offers the phone's own store, and stays closed for a while once closed", async () => {
    const user = userEvent.setup()
    onA(ANDROID)
    renderBanner('/mondays-kallithea')

    const link = screen.getByRole('link', { name: 'Get it on Google Play' })
    expect(link).toHaveAttribute(
      'href',
      'https://play.google.com/store/apps/details?id=gr.mondayscafe.order',
    )
    expect(
      screen.queryByRole('link', { name: 'Download on the App Store' }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByText("The Monday's app")).not.toBeInTheDocument()

    renderBanner('/mondays-kallithea') // a later visit
    expect(screen.queryByText("The Monday's app")).not.toBeInTheDocument()
  })

  it('offers the App Store on an iPhone', () => {
    onA(IPHONE)
    renderBanner('/mondays-kallithea')

    expect(screen.getByRole('link', { name: 'Download on the App Store' })).toHaveAttribute(
      'href',
      'https://apps.apple.com/gr/app/mondays-cafe/id6849226202',
    )
    expect(screen.queryByRole('link', { name: 'Get it on Google Play' })).not.toBeInTheDocument()
  })

  it('is not shown on computers or at checkout', () => {
    onA(WINDOWS)
    renderBanner()
    expect(screen.queryByText("The Monday's app")).not.toBeInTheDocument()

    onA(ANDROID)
    renderBanner('/mondays-kallithea/checkout')
    expect(screen.queryByText("The Monday's app")).not.toBeInTheDocument()
  })
})

describe('the footer badges', () => {
  afterEach(() => vi.restoreAllMocks())

  it('show every published store on a computer', () => {
    onA(WINDOWS)
    render(<AppBadges />)
    expect(screen.getByRole('link', { name: 'Get it on Google Play' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download on the App Store' })).toHaveAttribute(
      'href',
      'https://apps.apple.com/gr/app/mondays-cafe/id6849226202',
    )
  })
})
