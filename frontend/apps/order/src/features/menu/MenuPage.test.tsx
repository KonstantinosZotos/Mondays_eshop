import type { Menu, Store } from '@mondays/api'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'

import { routes } from '../../app/router'
import { menu, store } from '../../test/fixtures'
import { server } from '../../test/server'
import { useCart } from '../cart/cartStore'

function fakeApi({
  storeData = store,
  menuData = menu,
}: { storeData?: Store; menuData?: Menu } = {}) {
  const languages: string[] = []
  server.use(
    http.get('*/api/v1/stores/:slug/', ({ request, params }) => {
      languages.push(request.headers.get('Accept-Language') ?? '')
      return params.slug === store.slug
        ? HttpResponse.json(storeData)
        : HttpResponse.json({ detail: 'Not found.' }, { status: 404 })
    }),
    http.get('*/api/v1/stores/:slug/menu/', () => HttpResponse.json(menuData)),
  )
  return { languages }
}

function renderPage(path = '/syntagma') {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

describe('MenuPage', () => {
  beforeEach(async () => {
    useCart.getState().clear()
    await i18n.changeLanguage('en')
  })

  it('shows the menu and greys out unavailable products', async () => {
    const { languages } = fakeApi()
    renderPage()

    expect(await screen.findByRole('heading', { name: "Monday's Syntagma" })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Categories' })).toHaveTextContent('Coffee')
    expect(screen.getByRole('button', { name: /Brownie/ })).toBeDisabled()
    expect(languages).toContain('en') // the API is asked for English names
  })

  it('adds a product with options to the cart', async () => {
    const user = userEvent.setup()
    fakeApi()
    renderPage()

    await user.click(await screen.findByRole('button', { name: /Freddo Espresso/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Freddo Espresso' })
    expect(screen.getByRole('radio', { name: 'No sugar' })).toBeChecked() // pre-selected
    expect(screen.getByRole('radio', { name: /Oat milk/ })).toBeDisabled() // out of stock

    // Choosing Syrup opens its required flavour group.
    await user.click(screen.getByRole('checkbox', { name: /Syrup/ }))
    expect(screen.getByRole('button', { name: /Add/ })).toBeDisabled()
    expect(dialog).toHaveTextContent('Choose: Syrup flavour')

    await user.click(screen.getByRole('radio', { name: 'Caramel' }))
    await user.click(screen.getByRole('button', { name: 'More' }))
    const add = screen.getByRole('button', { name: 'Add · €6.60' }) // (3.00 + 0.30) × 2
    await user.click(add)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('Cart · 2 items')).toBeInTheDocument()
    expect(useCart.getState().lines[0].summary).toBe('No sugar, Syrup (Caramel)')
  })

  it('lets visitors browse but not order when the store is closed', async () => {
    const user = userEvent.setup()
    fakeApi({
      storeData: { ...store, status: 'closed', next_opening_at: '2099-01-01T07:00:00+02:00' },
    })
    renderPage()

    expect(await screen.findByText(/The store is closed\./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Freddo Espresso/ }))
    expect(await screen.findByRole('button', { name: 'The store is closed' })).toBeDisabled()
  })

  it('says when a store does not exist', async () => {
    fakeApi()
    renderPage('/unknown')

    expect(await screen.findByText('Store not found.')).toBeInTheDocument()
  })
})
