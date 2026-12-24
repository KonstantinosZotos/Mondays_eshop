import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppBadges } from './AppBadges'

describe('the app badges', () => {
  afterEach(() => vi.restoreAllMocks())

  it("narrow to an Android phone's store once in the browser", async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36',
    )
    render(<AppBadges />)

    const link = await screen.findByRole('link', { name: 'Get it on Google Play' })
    expect(link).toHaveAttribute(
      'href',
      'https://play.google.com/store/apps/details?id=gr.mondayscafe.order',
    )
    expect(
      screen.queryByRole('link', { name: 'Download on the App Store' }),
    ).not.toBeInTheDocument()
  })
})
