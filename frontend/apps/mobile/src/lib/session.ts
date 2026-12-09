import { persisted } from './persisted'

/**
 * The login: the session token allauth gave us at login. It is sent with
 * every request ("X-Session-Token") and forgotten at logout or when the
 * server says it has expired.
 */
export const sessionToken = persisted('mondays.session')
