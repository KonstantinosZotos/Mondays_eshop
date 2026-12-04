/**
 * Money in the browser is handled in whole cents (integers).
 *
 * The API sends prices as decimal strings ("3.40"). Adding them as JavaScript
 * numbers would give rounding errors (0.1 + 0.2 = 0.30000000000000004), so
 * they are converted to cents, added as integers, and formatted for display.
 */

export type Cents = number

/** "3.40" -> 340. */
export function toCents(price: string): Cents {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(price.trim())
  if (!match) throw new Error(`Not a price: "${price}"`)
  const [, sign, whole, fraction = ''] = match
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return sign ? -cents : cents
}

/** 340 -> "3,40 €" in Greek, "€3.40" in English. */
export function formatPrice(cents: Cents, currency: string, language: string): string {
  return new Intl.NumberFormat(language === 'el' ? 'el-GR' : 'en-GB', {
    style: 'currency',
    currency,
  }).format(cents / 100)
}
