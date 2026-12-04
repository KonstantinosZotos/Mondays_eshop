import { describe, expect, it } from 'vitest'

import { matchesSearch, normalizeForSearch } from './search'

describe('search', () => {
  it('ignores accents, capitals, final sigma and extra spaces', () => {
    expect(normalizeForSearch('  Φραπέ   Γλυκός ')).toBe('φραπε γλυκοσ')
    expect(normalizeForSearch('Προϊόντα')).toBe('προιοντα')
    expect(matchesSearch('φραπε', 'Φραπέ')).toBe(true)
    expect(matchesSearch('ΚΑΦΕΣ', 'Καφές')).toBe(true)
    expect(matchesSearch('freddo', 'Freddo espresso')).toBe(true)
  })

  it('needs every word, in any order, in any of the texts', () => {
    expect(matchesSearch('esp fred', 'Freddo espresso')).toBe(true)
    expect(matchesSearch('freddo βρώμης', 'Freddo espresso', 'Με γάλα βρώμης')).toBe(true)
    expect(matchesSearch('freddo latte', 'Freddo espresso')).toBe(false)
  })

  it('matches everything when the query is empty', () => {
    expect(matchesSearch('', 'Cappuccino')).toBe(true)
    expect(matchesSearch('   ', 'Cappuccino')).toBe(true)
  })

  it('skips missing texts', () => {
    expect(matchesSearch('cap', 'Cappuccino', null, undefined)).toBe(true)
  })
})
