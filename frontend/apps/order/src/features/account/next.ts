/**
 * Where to go after logging in (?next=/mondays-kallithea). Only paths inside
 * this site are accepted, so a link can't send customers to another website
 * after they log in (an "open redirect").
 */
export function safeNext(value: string | null, fallback = '/'): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return fallback
  }
  return value
}
