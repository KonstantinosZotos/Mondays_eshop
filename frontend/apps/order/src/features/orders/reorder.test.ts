import type { Menu, Order, OrderSummary } from '@mondays/api'
import { describe, expect, it } from 'vitest'

import { brownie, freddo, menu } from '../../test/fixtures'
import { orderToShow } from './recentOrders'
import { linesFromOrder } from '@mondays/web'

type Item = Order['items'][number]

function item(
  productId: number,
  modifiers: Item['modifiers'] = [],
  quantity = 1,
  notes = '',
): Item {
  return {
    product_id: productId,
    product_name: 'old name',
    quantity,
    unit_price: '9.99', // old price: never used
    line_total: '9.99',
    modifiers,
    notes,
  }
}

function option(id: number, children: { modifier_id: number }[] = []) {
  return {
    modifier_id: id,
    group_name: '',
    modifier_name: '',
    price: '0.00',
    children: children.map((c) => ({ ...c, group_name: '', modifier_name: '', price: '0.00' })),
  }
}

describe('linesFromOrder', () => {
  it("rebuilds items with nested options, today's names and prices, and their notes", () => {
    const syrupCaramel = option(302, [{ modifier_id: 401 }])
    const { lines, skipped } = linesFromOrder(
      { items: [item(freddo.id, [option(102), syrupCaramel], 2, 'No ice')] },
      menu,
    )

    expect(skipped).toBe(0)
    expect(lines).toEqual([
      {
        productId: freddo.id,
        name: 'Freddo Espresso',
        summary: 'Medium, Syrup (Caramel)',
        choices: [
          { modifier_id: 102, children: [] },
          { modifier_id: 302, children: [{ modifier_id: 401, children: [] }] },
        ],
        unitPrice: 330, // 3.00 + 0.30 syrup
        quantity: 2,
        notes: 'No ice',
      },
    ])
  })

  it('leaves out items that cannot be ordered as they were', () => {
    const { lines, skipped } = linesFromOrder(
      {
        items: [
          item(freddo.id, [option(102)]), // fine
          item(brownie.id, [], 2), // out of stock
          item(999), // no longer on the menu
          item(freddo.id, [option(102), option(202)]), // oat milk out of stock
          item(freddo.id, [option(102), option(302)]), // syrup without its required flavour
          item(freddo.id, []), // sugar is required now
        ],
      },
      menu,
    )

    expect(lines.map((line) => line.summary)).toEqual(['Medium'])
    expect(skipped).toBe(6)
  })

  it('leaves out options that no longer exist', () => {
    const noExtras: Menu = {
      ...menu,
      categories: [
        {
          ...menu.categories[0]!,
          products: [{ ...freddo, modifier_groups: freddo.modifier_groups.slice(0, 1) }],
        },
      ],
    }

    const { lines } = linesFromOrder(
      { items: [item(freddo.id, [option(102), option(301)])] },
      noExtras,
    )

    expect(lines).toEqual([])
  })
})

describe('orderToShow', () => {
  const now = new Date('2026-12-07T12:00:00Z').getTime()
  const summary = (id: string, status: OrderSummary['status'], updatedMinutesAgo = 0) =>
    ({
      public_id: id,
      status,
      updated_at: new Date(now - updatedMinutesAgo * 60_000).toISOString(),
    }) as OrderSummary

  it('prefers an order in progress over one that just finished', () => {
    const orders = [summary('new', 'completed'), summary('old', 'accepted', 30)]
    expect(orderToShow(orders, [], now)?.public_id).toBe('old')
  })

  it('shows a finished order for 15 minutes, unless closed', () => {
    expect(orderToShow([summary('a', 'completed', 10)], [], now)?.public_id).toBe('a')
    expect(orderToShow([summary('a', 'completed', 20)], [], now)).toBeUndefined()
    expect(orderToShow([summary('a', 'accepted')], ['a'], now)).toBeUndefined()
  })
})
