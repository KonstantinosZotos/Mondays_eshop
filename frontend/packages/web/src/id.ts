/**
 * A random ID in the UUID format (e.g. the checkout's one-time order ID).
 *
 * crypto.randomUUID() exists only on secure pages (https:// or localhost) and
 * in newer browsers; it's missing on http://192.168.x.x during development and
 * on older iPhones (Safari before 15.4). crypto.getRandomValues() works
 * everywhere, so it builds the same kind of ID (version 4) when needed.
 */
export function randomId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40 // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80 // variant 10
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
