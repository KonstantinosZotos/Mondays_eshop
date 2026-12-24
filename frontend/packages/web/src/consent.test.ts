import { describe, expect, it } from 'vitest'

import { cookieDomain } from './consent'

describe('the cookie choice', () => {
  it('is kept for mondayscafe.gr and all its subdomains, so it is asked once', () => {
    expect(cookieDomain('mondayscafe.gr')).toBe('.mondayscafe.gr')
    expect(cookieDomain('order.mondayscafe.gr')).toBe('.mondayscafe.gr')
    expect(cookieDomain('www.mondayscafe.gr')).toBe('.mondayscafe.gr')
  })

  it('stays on the computer’s own address while developing', () => {
    expect(cookieDomain('localhost')).toBe('')
    expect(cookieDomain('192.168.0.172')).toBe('')
  })
})
