import type { Menu, Store } from '@mondays/api'
import { focusManager } from '@tanstack/react-query'
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { freddo, menu, checkoutQuoteFor, store } from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { useCart } from '../cart/cartStore'

function fakeApi({
  storeData = store,
  menuData = menu,
}: { storeData?: Store; menuData?: Menu } = {}) {
  const languages: string[] = []
  const quotes = { count: 0 }
  server.use(
    http.get('*/api/v1/stores/:slug/', ({ request, params }) => {
      languages.push(request.headers.get('Accept-Language') ?? '')
      return params.slug === store.slug
        ? HttpResponse.json(storeData)
        : HttpResponse.json({ detail: 'Not found.' }, { status: 404 })
    }),
    http.get('*/api/v1/stores/:slug/menu/', () => HttpResponse.json(menuData)),
    http.post('*/api/v1/orders/quote/', () => {
      quotes.count += 1
      return HttpResponse.json(checkoutQuoteFor([]))
    }),
  )
  return { languages, quotes }
}

function renderPage(path = '/syntagma') {
  return renderApp(path)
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
    await user.type(screen.getByRole('textbox', { name: 'Notes' }), '  No ice ')
    await user.click(screen.getByRole('button', { name: 'More' }))
    const add = screen.getByRole('button', { name: 'Add · €6.60' }) // (3.00 + 0.30) × 2
    await user.click(add)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('Cart · 2 items')).toBeInTheDocument()
    expect(useCart.getState().lines[0].summary).toBe('No sugar, Syrup (Caramel)')
    expect(useCart.getState().lines[0].notes).toBe('No ice')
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

  it.each([
    [{ offers_delivery: false }, 'Delivery is closed for now. You can order for pickup.'],
    [{ offers_pickup: false }, 'Pickup is closed for now. You can order for delivery.'],
  ])('says when the store has switched an option off (%o)', async (change, message) => {
    fakeApi({ storeData: { ...store, ...change } })
    renderPage()

    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('searches the menu, ignoring accents and capitals', async () => {
    const user = userEvent.setup()
    fakeApi()
    renderPage()

    const search = await screen.findByRole('searchbox', { name: 'Search the menu' })
    await user.type(search, 'BROWN')
    expect(screen.getByRole('button', { name: /Brownie/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Freddo Espresso/ })).not.toBeInTheDocument()
    // Only the categories with results are left in the bar.
    expect(screen.getByRole('navigation', { name: 'Categories' })).toHaveTextContent(/^Sweets$/)

    await user.clear(search)
    await user.type(search, 'sweets') // a category's name shows all of it
    expect(screen.getByRole('button', { name: /Brownie/ })).toBeInTheDocument()

    await user.type(search, ' zzz')
    expect(screen.getByText('Nothing found for “sweets zzz”.')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Clear search' })[0])
    expect(search).toHaveValue('')
    expect(screen.getByRole('button', { name: /Freddo Espresso/ })).toBeInTheDocument()

    await user.type(search, 'xyz{Escape}')
    expect(search).toHaveValue('')
  })

  it('says when a store does not exist', async () => {
    fakeApi()
    renderPage('/unknown')

    expect(await screen.findByText('Store not found.')).toBeInTheDocument()
  })

  describe('while the page is open', () => {
    /** The menu as the server sends it after the store changed stock. */
    function menuWith(product: typeof freddo) {
      return { ...menu, categories: [{ ...menu.categories[0]!, products: [product] }] }
    }
    // Leaving and coming back to the tab refreshes the menu (like the 20 s timer).
    const refreshMenu = () =>
      act(() => {
        focusManager.setFocused(false)
        focusManager.setFocused(true)
      })

    it('shows a product going out of stock in the open popup', async () => {
      const user = userEvent.setup()
      fakeApi()
      renderPage()
      await user.click(await screen.findByRole('button', { name: /Freddo Espresso/ }))
      await screen.findByRole('dialog', { name: 'Freddo Espresso' })

      server.use(
        http.get('*/api/v1/stores/:slug/menu/', () =>
          HttpResponse.json(menuWith({ ...freddo, is_available: false })),
        ),
      )
      refreshMenu()

      expect(await screen.findByText('Just sold out.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Add ·/ })).toBeDisabled()
    })

    it('shows a chosen option going out of stock', async () => {
      const user = userEvent.setup()
      fakeApi()
      renderPage()
      await user.click(await screen.findByRole('button', { name: /Freddo Espresso/ }))
      await user.click(await screen.findByRole('radio', { name: 'Fresh milk' }))

      const [sugar, milk, extras] = freddo.modifier_groups
      const noFreshMilk = {
        ...freddo,
        modifier_groups: [
          sugar!,
          {
            ...milk!,
            modifiers: milk!.modifiers.map((m) =>
              m.name === 'Fresh milk' ? { ...m, is_available: false } : m,
            ),
          },
          extras!,
        ],
      }
      server.use(
        http.get('*/api/v1/stores/:slug/menu/', () => HttpResponse.json(menuWith(noFreshMilk))),
      )
      refreshMenu()

      expect(
        await screen.findByText('Sold out: Fresh milk. Please choose something else.'),
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Add ·/ })).toBeDisabled()
    })

    it('checks the cart again when the menu changes', async () => {
      useCart.getState().addLine('syntagma', 'EUR', {
        productId: 1,
        name: 'Freddo Espresso',
        summary: '',
        choices: [{ modifier_id: 101, children: [] }],
        unitPrice: 300,
        quantity: 1,
      })
      const { quotes } = fakeApi()
      renderPage()
      await waitFor(() => expect(quotes.count).toBeGreaterThan(0))
      const before = quotes.count

      refreshMenu()

      await waitFor(() => expect(quotes.count).toBeGreaterThan(before))
    })
  })
})
