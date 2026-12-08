import type { Address, Profile } from '@mondays/api'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { menu, checkoutQuoteFor, store } from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { useOrderSetup } from '../stores/orderSetup'

vi.mock('../../lib/places', () => ({
  isAddressSearchAvailable: () => true,
  searchAddresses: async () => [
    {
      id: 'p1',
      mainText: 'Ermou 10',
      secondaryText: 'Athina',
      pick: async () => ({
        label: 'Ermou 10, Athina 105 63',
        latitude: 37.9757,
        longitude: 23.7339,
        street: 'Ermou',
        streetNumber: '10',
        city: 'Athina',
        postalCode: '105 63',
      }),
    },
  ],
}))

const user = { display: 'Maria', email: 'maria@example.com', has_usable_password: true }
const authenticated = { status: 200, data: { user, methods: [] }, meta: { is_authenticated: true } }
const pending = (flow: string) => ({
  status: 401,
  data: { flows: [{ id: flow, is_pending: true }] },
  meta: { is_authenticated: false },
})
const profile: Profile = {
  email: 'maria@example.com',
  first_name: 'Maria',
  last_name: 'P',
  phone: '+306912345678',
  preferred_language: 'en',
  marketing_opt_in: false,
  date_joined: '2026-12-01T10:00:00Z',
}
const home: Address = {
  id: 7,
  label: 'Home',
  street: 'Ermou',
  street_number: '10',
  floor: '2',
  doorbell_name: 'Papadopoulou',
  city: 'Athina',
  postal_code: '105 63',
  notes: '',
  latitude: 37.9757,
  longitude: 23.7339,
  is_default: true,
}

/** Fake allauth + account API. `loggedIn` decides what the session answers. */
function fakeAuth({ loggedIn = false, addresses = [] as Address[] } = {}) {
  const requests: { url: string; body: unknown; csrf: string | null }[] = []
  const record = async (request: Request) => {
    requests.push({
      url: new URL(request.url).pathname,
      body: await request
        .clone()
        .json()
        .catch(() => null),
      csrf: request.headers.get('X-CSRFToken'),
    })
  }
  server.use(
    http.get('*/_allauth/browser/v1/auth/session', () =>
      loggedIn
        ? HttpResponse.json(authenticated)
        : HttpResponse.json(
            { status: 401, data: { flows: [] }, meta: { is_authenticated: false } },
            { status: 401 },
          ),
    ),
    http.post('*/_allauth/browser/v1/auth/login', async ({ request }) => {
      await record(request)
      const body = (await request.json()) as { password: string }
      return body.password === 'right-password'
        ? HttpResponse.json(authenticated)
        : HttpResponse.json(
            {
              status: 400,
              errors: [
                {
                  message: 'The email or password is not correct.',
                  code: 'email_password_mismatch',
                  param: 'password',
                },
              ],
            },
            { status: 400 },
          )
    }),
    http.post('*/_allauth/browser/v1/auth/signup', async ({ request }) => {
      await record(request)
      return HttpResponse.json(pending('verify_email'), { status: 401 })
    }),
    http.post('*/_allauth/browser/v1/auth/email/verify', () => HttpResponse.json(authenticated)),
    http.post('*/_allauth/browser/v1/auth/password/request', () =>
      HttpResponse.json(pending('password_reset_by_code'), { status: 401 }),
    ),
    http.post('*/_allauth/browser/v1/auth/password/reset', async ({ request }) => {
      await record(request)
      return HttpResponse.json(
        { status: 401, data: { flows: [] }, meta: { is_authenticated: false } },
        { status: 401 },
      )
    }),
    http.get('*/api/v1/accounts/me/', () => HttpResponse.json(profile)),
    http.get('*/api/v1/accounts/addresses/', () => HttpResponse.json(addresses)),
    http.post('*/api/v1/accounts/addresses/', async ({ request }) => {
      await record(request)
      const body = (await request.json()) as Omit<Address, 'id' | 'is_default'>
      addresses = [...addresses, { ...body, id: 99, is_default: addresses.length === 0 } as Address]
      return HttpResponse.json(addresses.at(-1), { status: 201 })
    }),
    http.get('*/api/v1/stores/', () => HttpResponse.json([store])),
    http.get('*/api/v1/stores/delivery-check/', () =>
      HttpResponse.json({ delivers: true, store: { ...store, distance_m: 900 } }),
    ),
    http.get('*/api/v1/stores/:slug/', () => HttpResponse.json(store)),
    http.get('*/api/v1/stores/:slug/menu/', () => HttpResponse.json(menu)),
    http.post('*/api/v1/orders/quote/', () => HttpResponse.json(checkoutQuoteFor([]))),
  )
  return requests
}

describe('accounts', () => {
  beforeEach(async () => {
    useOrderSetup.setState({ fulfilment: null, storeSlug: null, address: null })
    await i18n.changeLanguage('en')
  })

  it('logs in and returns to the page the customer came from', async () => {
    const u = userEvent.setup()
    fakeAuth()
    const router = renderApp('/account/login?next=/syntagma')

    await u.type(await screen.findByLabelText('Email'), 'maria@example.com')
    await u.type(screen.getByLabelText('Password'), 'right-password')
    await u.click(screen.getByRole('button', { name: 'Log in' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/syntagma'))
    expect(await screen.findByRole('link', { name: 'Maria' })).toHaveAttribute('href', '/account')
  })

  it('shows the error for a wrong password next to the field', async () => {
    const u = userEvent.setup()
    fakeAuth()
    renderApp('/account/login')

    await u.type(await screen.findByLabelText('Email'), 'maria@example.com')
    await u.type(screen.getByLabelText('Password'), 'wrong')
    await u.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByText('The email or password is not correct.')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true')
  })

  it('signs up, then verifies the email with the code', async () => {
    const u = userEvent.setup()
    const requests = fakeAuth()
    const router = renderApp('/account/signup')

    await u.type(await screen.findByLabelText('First name'), 'Maria')
    await u.type(screen.getByLabelText('Last name'), 'P')
    await u.type(screen.getByLabelText('Email'), 'maria@example.com')
    await u.type(screen.getByLabelText('Mobile phone'), '6912345678')
    await u.type(screen.getByLabelText('Password'), 'Coffee-lover-2026')
    await u.click(screen.getByRole('button', { name: 'Create account' }))

    await u.type(await screen.findByLabelText('Code'), 'abcd-efgh')
    await u.click(screen.getByRole('button', { name: 'Verify' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(requests.find((r) => r.url.endsWith('/signup'))?.body).toMatchObject({
      first_name: 'Maria',
      phone: '6912345678',
      preferred_language: 'en', // emails in the language the customer was using
    })
  })

  it('shows the typed password with the eye button, and hides it again', async () => {
    const u = userEvent.setup()
    fakeAuth()
    renderApp('/account/signup')

    const password = await screen.findByLabelText('Password')
    await u.type(password, 'Coffee-lover-2026')
    expect(password).toHaveAttribute('type', 'password')

    await u.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password).toHaveAttribute('type', 'text')
    expect(password).toHaveValue('Coffee-lover-2026')

    await u.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(password).toHaveAttribute('type', 'password')
  })

  it('resets the password with an emailed code', async () => {
    const u = userEvent.setup()
    const requests = fakeAuth()
    renderApp('/account/password/reset')

    await u.type(await screen.findByLabelText('Email'), 'maria@example.com')
    await u.click(screen.getByRole('button', { name: 'Send code' }))
    await u.type(await screen.findByLabelText('Code'), 'abcd-efgh')
    await u.type(screen.getByLabelText('New password'), 'New-coffee-2027')
    await u.click(screen.getByRole('button', { name: 'Save password' }))

    expect(await screen.findByText(/Your password was changed/)).toBeInTheDocument()
    expect(requests.at(-1)?.body).toEqual({ key: 'ABCD-EFGH', password: 'New-coffee-2027' })
  })

  it('sends visitors who are not logged in from the account page to login', async () => {
    fakeAuth()
    const router = renderApp('/account')

    await waitFor(() => expect(router.state.location.pathname).toBe('/account/login'))
    expect(router.state.location.search).toBe('?next=%2Faccount')
  })

  it('adds an address with floor and doorbell, sending the CSRF token', async () => {
    const u = userEvent.setup()
    document.cookie = 'csrftoken=test-token'
    const requests = fakeAuth({ loggedIn: true })
    renderApp('/account')

    await u.click(await screen.findByRole('button', { name: 'Add an address' }))
    await u.type(screen.getByRole('combobox', { name: 'Address' }), 'Ermou')
    await u.click(await screen.findByRole('option', { name: /Ermou 10/ }))
    await u.type(screen.getByLabelText('Floor'), '2')
    await u.type(screen.getByLabelText('Name on the doorbell'), 'Papadopoulou')
    await u.click(screen.getByRole('button', { name: 'Save address' }))

    expect(await screen.findByText(/Ermou 10, Athina/)).toBeInTheDocument()
    const created = requests.find((r) => r.url.endsWith('/addresses/'))
    expect(created?.body).toMatchObject({ street_number: '10', floor: '2', latitude: 37.9757 })
    expect(created?.csrf).toBe('test-token')
    document.cookie = 'csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
  })

  it('takes logged-in customers with a default address straight to the menu', async () => {
    fakeAuth({ loggedIn: true, addresses: [home] })
    const router = renderApp('/')

    await waitFor(() => expect(router.state.location.pathname).toBe('/syntagma'))
    expect(useOrderSetup.getState()).toMatchObject({
      fulfilment: 'delivery',
      address: expect.objectContaining({ savedAddressId: 7 }),
    })
  })
})
