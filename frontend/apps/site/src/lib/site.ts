/**
 * Addresses the site links to. Set them where the site is built (VITE_ means
 * they end up in the page, so never put secrets here):
 *   VITE_SITE_URL   this site, for links search engines read  (https://mondayscafe.gr)
 *   VITE_ORDER_URL  the ordering app                          (https://order.mondayscafe.gr)
 * The defaults are for development on this computer.
 */
export const SITE_URL = (import.meta.env.VITE_SITE_URL ?? 'https://mondayscafe.gr').replace(
  /\/$/,
  '',
)
export const ORDER_URL = (import.meta.env.VITE_ORDER_URL ?? 'http://localhost:5173').replace(
  /\/$/,
  '',
)

export const CONTACT = {
  email: 'info@mondayscafe.gr',
  phone: '+302109590952',
  phoneText: '210 959 0952',
  // from the current mondayscafe.gr
  instagram: 'https://www.instagram.com/mondaysgr/',
  facebook: 'https://www.facebook.com/mondaysgr/',
  youtube: 'https://www.youtube.com/channel/UCL-1GFxoh0WuWRNJz07fcGQ',
}

/**
 * A link into the ordering app: a store's menu, its start page on the pickup
 * or delivery tab, or another page of it ('account/signup').
 */
export function orderUrl(
  target: { store?: string; tab?: 'pickup' | 'delivery'; page?: string } = {},
): string {
  if (target.store) return `${ORDER_URL}/${target.store}`
  if (target.page) return `${ORDER_URL}/${target.page}`
  return target.tab ? `${ORDER_URL}/?tab=${target.tab}` : `${ORDER_URL}/`
}
