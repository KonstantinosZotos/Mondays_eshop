/**
 * The options a customer picks in the product popup, as plain data and pure
 * functions (no React), so the rules are easy to test. Shared by the ordering
 * website and the mobile app, so both follow exactly the same rules.
 *
 * They mirror the backend's rules (backend/apps/catalog/pricing.py) to give
 * instant feedback: required groups, maximum choices, nested groups. The
 * server still checks and prices everything again; this is for the user
 * experience, not for security.
 *
 * Shape: for each group id, the chosen modifiers; a chosen modifier holds the
 * choices made in the nested groups it opens.
 *
 *   { [sugarGroupId]: [{ modifierId: medium, children: {} }],
 *     [extrasGroupId]: [{ modifierId: syrup, children: { [flavourGroupId]: [{ caramel }] } }] }
 */
import type { MenuGroup, MenuProduct } from '@mondays/api'

import { type Cents, toCents } from './money'

// Top-level groups (MenuGroup) and nested groups (MenuNestedGroup) share these
// fields; nested options simply have no `groups`.
export interface OptionLike {
  id: number
  name: string
  price: string
  is_default: boolean
  is_available: boolean
  groups?: GroupLike[]
}

export interface GroupLike {
  id: number
  name: string
  min_choices: number
  max_choices: number
  modifiers: OptionLike[]
}

export interface Choice {
  modifierId: number
  children: Choices
}

export type Choices = Record<number, Choice[]>

/** The tree the API expects (see the cart quote endpoint, step 6b). */
export interface ApiModifierChoice {
  modifier_id: number
  children: ApiModifierChoice[]
}

// --- Building and changing choices --------------------------------------------------

/** Pre-selected options that are in stock, never more than a group allows. */
export function initialChoices(groups: readonly GroupLike[]): Choices {
  const choices: Choices = {}
  for (const group of groups) {
    choices[group.id] = group.modifiers
      .filter((option) => option.is_default && option.is_available)
      .slice(0, group.max_choices)
      .map((option) => newChoice(option))
  }
  return choices
}

/**
 * Click on an option.
 * - "Pick one" groups (max 1) behave like radio buttons: the click replaces the
 *   current choice. Clicking the chosen option again clears it if the group
 *   is optional.
 * - Other groups behave like checkboxes, up to the group's maximum.
 */
export function toggleOption(
  current: readonly Choice[],
  group: GroupLike,
  option: OptionLike,
): Choice[] {
  if (!option.is_available) return [...current]
  const isChosen = current.some((choice) => choice.modifierId === option.id)

  if (group.max_choices === 1) {
    if (isChosen) return group.min_choices === 0 ? [] : [...current]
    return [newChoice(option)]
  }
  if (isChosen) return current.filter((choice) => choice.modifierId !== option.id)
  if (current.length >= group.max_choices) return [...current]
  return [...current, newChoice(option)]
}

function newChoice(option: OptionLike): Choice {
  // Choosing "Syrup" also opens "Syrup flavour", with its own pre-selections.
  return { modifierId: option.id, children: initialChoices(option.groups ?? []) }
}

// --- Checking and pricing -----------------------------------------------------------

/** Groups that still need a choice, including nested groups of chosen options. */
export function missingGroups(groups: readonly GroupLike[], choices: Choices): GroupLike[] {
  const missing: GroupLike[] = []
  for (const group of groups) {
    const chosen = choices[group.id] ?? []
    if (chosen.length < group.min_choices) missing.push(group)
    for (const choice of chosen) {
      const option = findOption(group, choice.modifierId)
      if (option?.groups) missing.push(...missingGroups(option.groups, choice.children))
    }
  }
  return missing
}

/** Chosen options that have gone out of stock since they were picked (nested ones too). */
export function unavailableChoices(groups: readonly GroupLike[], choices: Choices): OptionLike[] {
  const gone: OptionLike[] = []
  for (const group of groups) {
    for (const choice of choices[group.id] ?? []) {
      const option = findOption(group, choice.modifierId)
      if (!option) continue
      if (!option.is_available) gone.push(option)
      gone.push(...unavailableChoices(option.groups ?? [], choice.children))
    }
  }
  return gone
}

/** The price of one item with its chosen options, in cents. */
export function unitPrice(product: MenuProduct, choices: Choices): Cents {
  return toCents(product.price) + optionsPrice(product.modifier_groups, choices)
}

function optionsPrice(groups: readonly GroupLike[], choices: Choices): Cents {
  let total = 0
  for (const group of groups) {
    for (const choice of choices[group.id] ?? []) {
      const option = findOption(group, choice.modifierId)
      if (!option) continue
      total += toCents(option.price) + optionsPrice(option.groups ?? [], choice.children)
    }
  }
  return total
}

// --- Converting -----------------------------------------------------------------------

/** The choices in the shape the API expects, in menu order. */
export function toApiChoices(groups: readonly GroupLike[], choices: Choices): ApiModifierChoice[] {
  return groups.flatMap((group) =>
    sortedChoices(group, choices[group.id] ?? []).map((choice) => ({
      modifier_id: choice.modifierId,
      children: toApiChoices(findOption(group, choice.modifierId)?.groups ?? [], choice.children),
    })),
  )
}

/** A short summary for the cart: "Medium, Oat milk, Syrup (Caramel)". */
export function describeChoices(groups: readonly GroupLike[], choices: Choices): string {
  return groups
    .flatMap((group) =>
      sortedChoices(group, choices[group.id] ?? []).map((choice) => {
        const option = findOption(group, choice.modifierId)
        if (!option) return ''
        const nested = describeChoices(option.groups ?? [], choice.children)
        return nested ? `${option.name} (${nested})` : option.name
      }),
    )
    .filter(Boolean)
    .join(', ')
}

function sortedChoices(group: GroupLike, chosen: readonly Choice[]): Choice[] {
  const position = (id: number) => group.modifiers.findIndex((option) => option.id === id)
  return [...chosen].sort((a, b) => position(a.modifierId) - position(b.modifierId))
}

function findOption(group: GroupLike, id: number): OptionLike | undefined {
  return group.modifiers.find((option) => option.id === id)
}

export type { MenuGroup }
