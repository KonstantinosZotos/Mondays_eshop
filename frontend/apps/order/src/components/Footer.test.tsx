import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { beforeEach, describe, expect, it } from 'vitest'

import { renderApp } from '../test/render'

// Tests run without VITE_SITE_URL: the site's development address.
const SITE = 'http://localhost:5175'

describe('links to the marketing site', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('el')
  })

  it("lead from the logo and the footer to the site's pages, in Greek", async () => {
    renderApp('/account/login')

    expect(await screen.findByRole('link', { name: "Monday's: αρχική σελίδα" })).toHaveAttribute(
      'href',
      `${SITE}/`,
    )
    const site = screen.getByRole('navigation', { name: "Monday's" })
    expect(within(site).getByRole('link', { name: 'Καταστήματα' })).toHaveAttribute(
      'href',
      `${SITE}/stores`,
    )
    const legal = screen.getByRole('navigation', { name: 'Νομικά' })
    expect(within(legal).getByRole('link', { name: 'Όροι χρήσης' })).toHaveAttribute(
      'href',
      `${SITE}/legal/terms`,
    )
  })

  it("follow the app's language", async () => {
    renderApp('/account/login')
    await userEvent.click(await screen.findByRole('button', { name: 'EN' }))

    expect(screen.getByRole('link', { name: "Monday's: home page" })).toHaveAttribute(
      'href',
      `${SITE}/en`,
    )
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
      'href',
      `${SITE}/en/legal/privacy`,
    )
  })
})
