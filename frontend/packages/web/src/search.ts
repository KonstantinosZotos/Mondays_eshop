/**
 * Searching a list that is already on the screen (the menu, the stock page).
 * The lists are small (a few hundred items), so filtering them in the browser
 * is instant and needs no server.
 */

/**
 * Lower case, no accents, single spaces, so "Φραπέ" and "φραπε" are equal.
 * The final sigma becomes σ ("καφές" is found by "καφεσ" too).
 */
export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFD') // "έ" -> "ε" + accent mark...
    .replace(/\p{M}/gu, '') // ...and the marks are dropped
    .toLowerCase()
    .replace(/ς/g, 'σ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Whether every word of the query appears in one of the texts, in any order:
 * "esp fred" finds "Freddo espresso". An empty query matches everything.
 */
export function matchesSearch(query: string, ...texts: (string | null | undefined)[]): boolean {
  const words = normalizeForSearch(query).split(' ').filter(Boolean)
  if (words.length === 0) return true
  const haystack = normalizeForSearch(texts.filter(Boolean).join(' '))
  return words.every((word) => haystack.includes(word))
}
