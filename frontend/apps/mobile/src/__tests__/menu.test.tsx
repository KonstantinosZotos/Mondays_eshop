import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import AccountTab from '../app/(tabs)/account'
import StoresScreen from '../app/stores'
import { MenuScreen } from '../features/menu/MenuScreen'
import { savedStore } from '../features/stores/queries'
import i18n from '../i18n'
import { fakeApi } from '../test/fakeApi'
import { menu, store } from '../test/fixtures'
import { renderScreen } from '../test/render'
import { stored } from '../test/setup'

describe('menu', () => {
  it('asks for a store first, then shows its menu with prices and stock', async () => {
    const sent = fakeApi({
      'GET /api/v1/stores/': () => ({ body: [store] }),
      'GET /api/v1/stores/mondays-tavros/menu/': () => ({ body: menu }),
    })
    await renderScreen(<MenuScreen />)

    await fireEvent.press(await screen.findByText("Monday's Tavros"))

    expect(await screen.findByText('Freddo espresso')).toBeOnTheScreen()
    expect(screen.getByText('€2.30')).toBeOnTheScreen()
    expect(screen.getByText('Out of stock')).toBeOnTheScreen() // the cappuccino
    expect(stored.get('mondays.store')).toBe('mondays-tavros') // remembered for next time
    // The API answers in the app's language.
    expect(sent.at(-1)?.headers.get('Accept-Language')).toBe('en')
  })

  it('says when the store is closed, but still shows the menu', async () => {
    fakeApi({
      'GET /api/v1/stores/': () => ({ body: [{ ...store, status: 'closed' }] }),
      'GET /api/v1/stores/mondays-tavros/menu/': () => ({ body: menu }),
    })
    savedStore.set('mondays-tavros') // chosen on an earlier launch
    await renderScreen(<MenuScreen />)

    expect(await screen.findByText(/The store is closed/)).toBeOnTheScreen()
    expect(screen.getByText('Freddo espresso')).toBeOnTheScreen()
  })
})

describe('changing the store', () => {
  it('switches the menu to the store picked in the store list', async () => {
    const kallithea = { ...store, slug: 'mondays-kallithea', name: "Monday's Kallithea" }
    const sent = fakeApi({
      'GET /api/v1/stores/': () => ({ body: [store, kallithea] }),
      'GET /api/v1/stores/mondays-tavros/menu/': () => ({ body: menu }),
      'GET /api/v1/stores/mondays-kallithea/menu/': () => ({
        body: { ...menu, store: 'mondays-kallithea' },
      }),
    })
    savedStore.set('mondays-tavros')
    // The menu with the store list open over it, as on the phone.
    await renderScreen(
      <>
        <MenuScreen />
        <StoresScreen />
      </>,
    )
    await screen.findByText('Freddo espresso')

    const kallitheaCards = await screen.findAllByText("Monday's Kallithea")
    await fireEvent.press(kallitheaCards.at(-1)!)

    expect(router.back).toHaveBeenCalled() // the list closes
    // After loading Kallithea's menu, the header shows it (in the list too: twice).
    await waitFor(() => expect(screen.getAllByText("Monday's Kallithea")).toHaveLength(2))
    expect(screen.getByText('Freddo espresso')).toBeOnTheScreen()
    expect(sent.some((r) => r.path === '/api/v1/stores/mondays-kallithea/menu/')).toBe(true)
    expect(stored.get('mondays.store')).toBe('mondays-kallithea')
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
