import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { store } from '../../test/fixtures'
import { loggedInAs, renderPortal } from '../../test/render'

describe('portal access', () => {
  it('sends visitors who are not logged in to the login page', async () => {
    const { router } = renderPortal('/stores/kallithea')
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  })

  it('explains when an account works in no store', async () => {
    loggedInAs([])
    renderPortal('/')
    expect(await screen.findByText(/δεν έχει πρόσβαση σε κανένα κατάστημα/)).toBeInTheDocument()
  })

  it('takes staff of one store straight to its board', async () => {
    loggedInAs([store])
    const { router } = renderPortal('/')
    await waitFor(() => expect(router.state.location.pathname).toBe('/stores/kallithea'))
  })
})
