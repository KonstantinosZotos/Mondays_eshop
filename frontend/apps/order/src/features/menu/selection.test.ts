import { describe, expect, it } from 'vitest'

import { freddo } from '../../test/fixtures'
import {
  unavailableChoices,
  describeChoices,
  initialChoices,
  missingGroups,
  toApiChoices,
  toggleOption,
  unitPrice,
} from '@mondays/web'

const [sugar, milk, extras] = freddo.modifier_groups
const option = (groupIndex: number, name: string) =>
  freddo.modifier_groups[groupIndex].modifiers.find((m) => m.name === name)!

describe('initialChoices', () => {
  it('pre-selects default options', () => {
    const choices = initialChoices(freddo.modifier_groups)
    expect(choices[sugar.id].map((c) => c.modifierId)).toEqual([101])
    expect(choices[milk.id]).toEqual([])
  })
})

describe('toggleOption', () => {
  it('replaces the choice in a pick-one group', () => {
    const chosen = toggleOption(initialChoices([sugar])[sugar.id], sugar, option(0, 'Medium'))
    expect(chosen.map((c) => c.modifierId)).toEqual([102])
  })

  it('keeps a required pick-one choice when clicked again', () => {
    const chosen = initialChoices([sugar])[sugar.id]
    expect(toggleOption(chosen, sugar, option(0, 'No sugar'))).toHaveLength(1)
  })

  it('clears an optional pick-one choice when clicked again', () => {
    const chosen = toggleOption([], milk, option(1, 'Fresh milk'))
    expect(toggleOption(chosen, milk, option(1, 'Fresh milk'))).toEqual([])
  })

  it('ignores out-of-stock options', () => {
    expect(toggleOption([], milk, option(1, 'Oat milk'))).toEqual([])
  })

  it('allows several choices up to the maximum', () => {
    let chosen = toggleOption([], extras, option(2, 'Extra shot'))
    chosen = toggleOption(chosen, extras, option(2, 'Cream'))
    chosen = toggleOption(chosen, extras, option(2, 'Syrup')) // a third: over the maximum of 2
    expect(chosen.map((c) => c.modifierId)).toEqual([301, 303])
  })
})

describe('missingGroups and prices', () => {
  it('requires the nested group of a chosen option', () => {
    const choices = initialChoices(freddo.modifier_groups)
    choices[extras.id] = toggleOption([], extras, option(2, 'Syrup'))

    expect(missingGroups(freddo.modifier_groups, choices).map((g) => g.name)).toEqual([
      'Syrup flavour',
    ])
  })

  it('adds option prices, including nested ones, in cents', () => {
    const choices = initialChoices(freddo.modifier_groups)
    const [syrup] = toggleOption([], extras, option(2, 'Syrup'))
    syrup.children[40] = [{ modifierId: 401, children: {} }]
    choices[extras.id] = [...toggleOption([], extras, option(2, 'Extra shot')), syrup]

    expect(missingGroups(freddo.modifier_groups, choices)).toEqual([])
    expect(unitPrice(freddo, choices)).toBe(300 + 50 + 30) // 3.00 + shot + syrup
  })
})

describe('converting', () => {
  it('builds the API tree and a summary in menu order', () => {
    const choices = initialChoices(freddo.modifier_groups)
    const [syrup] = toggleOption([], extras, option(2, 'Syrup'))
    syrup.children[40] = [{ modifierId: 402, children: {} }]
    // Chosen in reverse order on screen; output follows the menu.
    choices[extras.id] = [syrup, ...toggleOption([], extras, option(2, 'Extra shot'))]

    expect(toApiChoices(freddo.modifier_groups, choices)).toEqual([
      { modifier_id: 101, children: [] },
      { modifier_id: 301, children: [] },
      { modifier_id: 302, children: [{ modifier_id: 402, children: [] }] },
    ])
    expect(describeChoices(freddo.modifier_groups, choices)).toBe(
      'No sugar, Extra shot, Syrup (Vanilla)',
    )
  })
})

describe('unavailableChoices', () => {
  it('finds chosen options that ran out', () => {
    const groups = freddo.modifier_groups
    const choices = {
      10: [{ modifierId: 102, children: {} }],
      20: [{ modifierId: 202, children: {} }], // oat milk: out of stock in the fixture
      30: [],
    }

    expect(unavailableChoices(groups, choices).map((o) => o.name)).toEqual(['Oat milk'])
  })
})
