import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import AccountTab from '../app/(tabs)/account'
import SetupScreen from '../app/setup'
import { MenuScreen } from '../features/menu/MenuScreen'
import { savedSetup } from '../features/stores/OrderSetup'
import i18n from '../i18n'
import { sessionToken } from '../lib/session'
import { fakeApi } from '../test/fakeApi'
import { home, menu, store, storeNearby, user } from '../test/fixtures'
import { refreshControl } from '../test/refreshControl'
import { renderScreen } from '../test/render'
import { stored } from '../test/setup'

const loggedIn = {
  'GET /_allauth/app/v1/auth/session': () => ({
    body: { status: 200, data: { user }, meta: { is_authenticated: true } },
  }),
}
const tavrosMenu = { 'GET /api/v1/stores/mondays-tavros/menu/': () => ({ body: menu }) }
const delivers = {
  'GET /api/v1/stores/delivery-check/': () => ({ body: { delivers: true, store: storeNearby } }),
}

function logIn() {
  sessionToken.set('tok-123')
}

describe('how to order', () => {
  it('pickup: choose a store, then see its menu with prices and stock', async () => {
    fakeApi({ 'GET /api/v1/stores/': () => ({ body: [store] }), ...tavrosMenu })
    await renderScreen(<MenuScreen />)

    await fireEvent.press(screen.getByRole('tab', { name: 'Pickup' }))
    await fireEvent.press(await screen.findByText("Monday's Tavros"))

    expect(await screen.findByText('Freddo espresso')).toBeOnTheScreen()
    expect(screen.getByText('€2.30')).toBeOnTheScreen()
    expect(screen.getByText('Out of stock')).toBeOnTheScreen() // the cappuccino
    expect(screen.getByText("Pickup: Monday's Tavros")).toBeOnTheScreen()
    expect(JSON.parse(stored.get('mondays.setup')!)).toMatchObject({
      fulfilment: 'pickup',
      storeSlug: 'mondays-tavros',
    })
  })

  it('delivery needs an account', async () => {
    fakeApi({})
    await renderScreen(<MenuScreen />)

    expect(screen.getByText(/Delivery needs an account/)).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Log in' })).toBeOnTheScreen()
  })

  it('delivery to a saved address: finds the store that delivers there', async () => {
    logIn()
    const sent = fakeApi({
      ...loggedIn,
      'GET /api/v1/accounts/addresses/': () => ({ body: [home] }),
      'GET /api/v1/stores/': () => ({ body: [store] }),
      ...delivers,
      ...tavrosMenu,
    })
    await renderScreen(<MenuScreen />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Home' }))
    expect(await screen.findByText('Delivered by')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'See the menu' }))

    expect(await screen.findByText('Freddo espresso')).toBeOnTheScreen()
    expect(screen.getByText('Delivery to Ermou 10')).toBeOnTheScreen()
    const check = sent.find((r) => r.path === '/api/v1/stores/delivery-check/')
    expect(check?.headers.get('X-Session-Token')).toBe('tok-123') // logged in with the token
  })

  it('delivery to a searched address, through our server', async () => {
    logIn()
    const sent = fakeApi({
      ...loggedIn,
      'GET /api/v1/accounts/addresses/': () => ({ body: [] }),
      'GET /api/v1/places/suggestions/': () => ({
        body: [{ id: 'ChIJ-ermou-10-id', main_text: 'Ermou 10', secondary_text: 'Athina, Greece' }],
      }),
      'GET /api/v1/places/ChIJ-ermou-10-id/': () => ({
        body: {
          label: 'Ermou 10, Athina 105 63, Greece',
          latitude: 37.9757,
          longitude: 23.7339,
          street: 'Ermou',
          street_number: '10',
          city: 'Athina',
          postal_code: '105 63',
        },
      }),
      ...delivers,
    })
    await renderScreen(<MenuScreen />)

    await fireEvent.changeText(await screen.findByLabelText('Delivery address'), 'ermou 10')
    await fireEvent.press(await screen.findByText('Ermou 10'))

    expect(await screen.findByText('Delivered by')).toBeOnTheScreen()
    const search = sent.find((r) => r.path === '/api/v1/places/suggestions/')
    const pick = sent.find((r) => r.path === '/api/v1/places/ChIJ-ermou-10-id/')
    // One session for the search and the pick: Google bills it once.
    const session = (path: string) => new URL(`http://x${path}`).searchParams.get('session')
    expect(search).toBeDefined()
    expect(pick).toBeDefined()
    expect(session(search!.url)).toBe(session(pick!.url))
  })

  it('says when no store delivers to the address', async () => {
    logIn()
    fakeApi({
      ...loggedIn,
      'GET /api/v1/accounts/addresses/': () => ({ body: [home] }),
      'GET /api/v1/stores/delivery-check/': () => ({ body: { delivers: false, store: null } }),
    })
    await renderScreen(<MenuScreen />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Home' }))

    expect(await screen.findByText("We don't deliver to this address yet.")).toBeOnTheScreen()
  })

  it('says when the store is closed, but still shows the menu', async () => {
    fakeApi({
      'GET /api/v1/stores/': () => ({ body: [{ ...store, status: 'closed' }] }),
      ...tavrosMenu,
    })
    savedSetup.set(
      JSON.stringify({ fulfilment: 'pickup', storeSlug: 'mondays-tavros', address: null }),
    )
    await renderScreen(<MenuScreen />)

    expect(await screen.findByText(/The store is closed/)).toBeOnTheScreen()
    expect(screen.getByRole('alert')).toHaveTextContent(/The store is closed/) // the red notice
    expect(screen.getByText('Freddo espresso')).toBeOnTheScreen()
  })

  it('shows the store open once it opens, when the menu is pulled down', async () => {
    let status = 'closed'
    fakeApi({
      'GET /api/v1/stores/': () => ({ body: [{ ...store, status }] }),
      ...tavrosMenu,
    })
    savedSetup.set(
      JSON.stringify({ fulfilment: 'pickup', storeSlug: 'mondays-tavros', address: null }),
    )
    await renderScreen(<MenuScreen />)
    expect(await screen.findByRole('alert')).toBeOnTheScreen()

    status = 'open' // the store opens
    await fireEvent(refreshControl(), 'refresh')

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeOnTheScreen())
    expect(screen.getByText('Open')).toBeOnTheScreen()
  })

  it('changing to another store switches the menu', async () => {
    const kallithea = { ...store, slug: 'mondays-kallithea', name: "Monday's Kallithea" }
    const sent = fakeApi({
      'GET /api/v1/stores/': () => ({ body: [store, kallithea] }),
      ...tavrosMenu,
      'GET /api/v1/stores/mondays-kallithea/menu/': () => ({
        body: { ...menu, store: 'mondays-kallithea' },
      }),
    })
    savedSetup.set(
      JSON.stringify({ fulfilment: 'pickup', storeSlug: 'mondays-tavros', address: null }),
    )
    // The menu with the "how to order" screen open over it, as on the phone.
    await renderScreen(
      <>
        <MenuScreen />
        <SetupScreen />
      </>,
    )
    await screen.findByText('Freddo espresso')

    await fireEvent.press(screen.getByRole('tab', { name: 'Pickup' }))
    await fireEvent.press(await screen.findByText("Monday's Kallithea"))

    expect(router.back).toHaveBeenCalled() // the screen closes
    expect(await screen.findByText("Pickup: Monday's Kallithea")).toBeOnTheScreen()
    await waitFor(() =>
      expect(sent.some((r) => r.path === '/api/v1/stores/mondays-kallithea/menu/')).toBe(true),
    )
  })
})

describe('language', () => {
  it('switches to Greek and remembers it', async () => {
    await renderScreen(<AccountTab />)

    await fireEvent.press(screen.getByRole('radio', { name: 'Ελληνικά' }))

    expect(await screen.findByText('Λογαριασμός')).toBeOnTheScreen()
    expect(i18n.language).toBe('el')
    expect(stored.get('mondays.language')).toBe('el')
  })
})

describe('menu search and categories', () => {
  const juice = {
    id: 3,
    name: 'Φυσικός χυμός πορτοκάλι',
    description: 'Φρεσκοστυμμένος.',
    image: null,
    price: '3.50',
    is_available: true,
    modifier_groups: [],
  }
  const twoCategories = {
    ...menu,
    categories: [
      ...menu.categories,
      { slug: 'juices', name: 'Juices', image: null, products: [juice] },
    ],
  }

  async function openMenu() {
    fakeApi({
      'GET /api/v1/stores/': () => ({ body: [store] }),
      'GET /api/v1/stores/mondays-tavros/menu/': () => ({ body: twoCategories }),
    })
    savedSetup.set(
      JSON.stringify({ fulfilment: 'pickup', storeSlug: 'mondays-tavros', address: null }),
    )
    await renderScreen(<MenuScreen />)
    await screen.findByText('Freddo espresso')
  }

  it('finds products without accents or capitals, and says when nothing matches', async () => {
    await openMenu()

    await fireEvent.changeText(screen.getByLabelText('Search the menu'), 'ΧΥΜΟΣ')
    expect(await screen.findByText('Φυσικός χυμός πορτοκάλι')).toBeOnTheScreen()
    expect(screen.queryByText('Freddo espresso')).not.toBeOnTheScreen()

    await fireEvent.changeText(screen.getByLabelText('Search the menu'), 'pizza')
    expect(await screen.findByText('Nothing found for “pizza”.')).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }))
    expect(await screen.findByText('Freddo espresso')).toBeOnTheScreen()
  })

  it('lists the categories at the top and marks the chosen one', async () => {
    await openMenu()

    const coffee = screen.getByRole('button', { name: 'Coffee' })
    const juices = screen.getByRole('button', { name: 'Juices' })
    expect(coffee).toBeSelected() // the first, at the start
    await fireEvent.press(juices)
    expect(screen.getByRole('button', { name: 'Juices' })).toBeSelected()
    expect(screen.getByRole('button', { name: 'Coffee' })).not.toBeSelected()
  })
})
