import type { Store } from '@mondays/api'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PickedAddress } from '../../lib/places'
import { menu, otherStore, checkoutQuoteFor, store } from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { useCart } from '../cart/cartStore'
import { useOrderSetup } from './orderSetup'

// Replace Google Places with a fake: typing anything suggests one address.
const ermou: PickedAddress = {
  label: 'Ermou 10, Athina 105 63',
  latitude: 37.9757,
  longitude: 23.7339,
  street: 'Ermou',
  streetNumber: '10',
  city: 'Athina',
  postalCode: '105 63',
}
let pickedAddress = ermou
vi.mock('../../lib/places', () => ({
  isAddressSearchAvailable: () => true,
  searchAddresses: async () => [
    { id: 'p1', mainText: 'Ermou 10', secondaryText: 'Athina', pick: async () => pickedAddress },
  ],
}))

function fakeApi({
  delivers = true,
  deliveryOff = false,
  stores = [store, otherStore],
}: { delivers?: boolean; deliveryOff?: boolean; stores?: Store[] } = {}) {
  server.use(
    http.get('*/api/v1/stores/delivery-check/', () =>
      HttpResponse.json(
        deliveryOff // the area's store, with delivery switched off for now
          ? { delivers: false, store: { ...store, offers_delivery: false, distance_m: 900 } }
          : delivers
            ? { delivers: true, store: { ...store, distance_m: 900 } }
            : { delivers: false, store: null },
      ),
    ),
    http.get('*/api/v1/stores/', () => HttpResponse.json(stores)),
    http.get('*/api/v1/stores/:slug/', () => HttpResponse.json(store)),
    http.get('*/api/v1/stores/:slug/menu/', () => HttpResponse.json(menu)),
    http.post('*/api/v1/orders/quote/', () => HttpResponse.json(checkoutQuoteFor([]))),
  )
}

async function typeAddress(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByRole('combobox', { name: 'Delivery address' }), 'Ermou')
  await user.click(await screen.findByRole('option', { name: /Ermou 10/ }))
}

describe('choosing delivery or pickup', () => {
  beforeEach(async () => {
    pickedAddress = ermou
    useOrderSetup.setState({ fulfilment: null, storeSlug: null, address: null })
    useCart.getState().clear()
    await i18n.changeLanguage('en')
  })

  it('finds the store that delivers to an address', async () => {
    const user = userEvent.setup()
    fakeApi()
    const router = renderApp('/')

    await typeAddress(user)
    expect(await screen.findByText("Monday's Syntagma")).toBeInTheDocument()
    expect(screen.getByText(/Delivery fee €1.50 · minimum order €8.00/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'See the menu' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/syntagma'))
    expect(useOrderSetup.getState()).toMatchObject({
      fulfilment: 'delivery',
      storeSlug: 'syntagma',
      address: ermou,
    })
  })

  it('hides the previous result as soon as a new address is typed', async () => {
    const user = userEvent.setup()
    fakeApi()
    renderApp('/')

    await typeAddress(user)
    expect(await screen.findByRole('button', { name: 'See the menu' })).toBeInTheDocument()

    await user.type(screen.getByRole('combobox', { name: 'Delivery address' }), 'x')

    expect(screen.queryByRole('button', { name: 'See the menu' })).not.toBeInTheDocument()
  })

  it('offers pickup when nobody delivers there', async () => {
    const user = userEvent.setup()
    fakeApi({ delivers: false })
    renderApp('/')

    await typeAddress(user)
    await user.click(await screen.findByRole('button', { name: 'Pick up from a store instead' }))

    expect(screen.getByRole('tab', { name: 'Pickup' })).toHaveAttribute('aria-selected', 'true')
  })

  it("says when the area's store has closed delivery, and offers pickup from it", async () => {
    const user = userEvent.setup()
    fakeApi({ deliveryOff: true })
    const router = renderApp('/')

    await typeAddress(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Monday's Syntagma isn't delivering right now.",
    )
    expect(screen.queryByRole('button', { name: 'See the menu' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: "Pick up from Monday's Syntagma" }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/syntagma'))
    expect(useOrderSetup.getState()).toMatchObject({ fulfilment: 'pickup', storeSlug: 'syntagma' })
  })

  it('asks for a street number', async () => {
    const user = userEvent.setup()
    pickedAddress = { ...ermou, streetNumber: '' }
    fakeApi()
    renderApp('/')

    await typeAddress(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('street number')
  })

  it('lists stores for pickup', async () => {
    const user = userEvent.setup()
    fakeApi()
    const router = renderApp('/')

    await user.click(await screen.findByRole('tab', { name: 'Pickup' }))
    await user.click(await screen.findByRole('button', { name: /Monday's Piraeus/ }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/piraeus'))
    expect(useOrderSetup.getState().fulfilment).toBe('pickup')
  })

  it('shows stores with pickup closed, but they cannot be chosen', async () => {
    const user = userEvent.setup()
    fakeApi({ stores: [store, { ...otherStore, offers_pickup: false }] })
    renderApp('/')

    await user.click(await screen.findByRole('tab', { name: 'Pickup' }))
    const closed = await screen.findByRole('button', { name: /Monday's Piraeus/ })

    expect(closed).toBeDisabled()
    expect(closed).toHaveTextContent('Pickup closed')
    expect(screen.getByRole('button', { name: /Monday's Syntagma/ })).toBeEnabled()
  })

  it('opens the tab the marketing site asked for', async () => {
    fakeApi()
    renderApp('/?tab=pickup')

    expect(await screen.findByRole('tab', { name: 'Pickup' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  it('sends returning customers straight to their store', async () => {
    useOrderSetup.setState({ fulfilment: 'pickup', storeSlug: 'syntagma', address: null })
    fakeApi()
    const router = renderApp('/')

    await waitFor(() => expect(router.state.location.pathname).toBe('/syntagma'))
  })
})
