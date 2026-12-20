/**
 * "Order again": turn a past order into cart lines for today's menu.
 *
 * The order remembers product and option ids. Each item is rebuilt against
 * the current menu with the same rules as the product popup (selection.ts).
 * Items that can't be ordered as they were are left out: the product or an
 * option is gone or out of stock, or the product's options changed so the
 * old choices no longer fit (for example a new required group).
 *
 * Prices come from today's menu; the server prices the cart again anyway.
 * Shared by the ordering website and the mobile app.
 */
import type { Menu, MenuProduct, Order } from '@mondays/api'

import type { Cents } from './money'
import {
  type ApiModifierChoice,
  type Choice,
  type Choices,
  describeChoices,
  type GroupLike,
  missingGroups,
  toApiChoices,
  unitPrice,
} from './selection'

/** The longest note for one product (the backend's limit). */
export const LINE_NOTES_MAX_LENGTH = 140

/** A cart line rebuilt from the order (the same shape as both apps' cart lines). */
export interface NewCartLine {
  productId: number
  name: string
  summary: string
  choices: ApiModifierChoice[]
  unitPrice: Cents
  quantity: number
  notes: string
}

type OrderedOption = Order['items'][number]['modifiers'][number]
interface OptionRef {
  modifier_id: number
  children?: readonly { modifier_id: number }[]
}

export interface Reorder {
  lines: NewCartLine[]
  /** How many items (counting quantities) couldn't be added. */
  skipped: number
}

export function linesFromOrder(order: Pick<Order, 'items'>, menu: Menu): Reorder {
  const products = new Map(
    menu.categories.flatMap((category) => category.products).map((p) => [p.id, p]),
  )
  const lines: NewCartLine[] = []
  let skipped = 0

  for (const item of order.items) {
    const product = products.get(item.product_id)
    const choices = product?.is_available ? rebuildChoices(product, item.modifiers) : null
    if (!product || !choices) {
      skipped += item.quantity
      continue
    }
    const groups = product.modifier_groups
    lines.push({
      productId: product.id,
      name: product.name,
      summary: describeChoices(groups, choices),
      choices: toApiChoices(groups, choices),
      unitPrice: unitPrice(product, choices),
      quantity: item.quantity,
      notes: item.notes ?? '',
    })
  }
  return { lines, skipped }
}

function rebuildChoices(product: MenuProduct, ordered: readonly OrderedOption[]): Choices | null {
  const choices = matchOptions(product.modifier_groups, ordered)
  if (!choices || missingGroups(product.modifier_groups, choices).length > 0) return null
  return choices
}

/** The ordered options placed in today's groups, or null if any doesn't fit. */
function matchOptions(groups: readonly GroupLike[], ordered: readonly OptionRef[]): Choices | null {
  const choices: Choices = Object.fromEntries(groups.map((group) => [group.id, [] as Choice[]]))

  for (const option of ordered) {
    const group = groups.find((g) => g.modifiers.some((m) => m.id === option.modifier_id))
    const current = group?.modifiers.find((m) => m.id === option.modifier_id)
    if (!group || !current?.is_available) return null

    const children = matchOptions(current.groups ?? [], option.children ?? [])
    if (!children) return null

    const chosen = choices[group.id]!
    if (chosen.length >= group.max_choices) return null
    chosen.push({ modifierId: current.id, children })
  }
  return choices
}
