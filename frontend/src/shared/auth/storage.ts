import type { User } from '../types/api'

/** localStorage key holding the session. Exported so other tabs' changes can be detected. */
export const SESSION_KEY = 'ticketing.session'

export interface Session {
  token: string
  user: User
}

/** Expiry time (epoch ms) from the JWT `exp` claim, or null if the token doesn't carry one. */
export const tokenExpiry = (token: string): number | null => {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { exp } = JSON.parse(atob(payload)) as { exp?: unknown }
    return typeof exp === 'number' ? exp * 1000 : null
  } catch {
    return null // not readable: the server still decides, and a 401 logs the user out
  }
}

const isSession = (value: unknown): value is Session => {
  const s = value as Partial<Session> | null
  return typeof s?.token === 'string' && typeof s.user?.id === 'string' && typeof s.user.role === 'string'
}

export const clearSession = (): void => {
  localStorage.removeItem(SESSION_KEY)
}

/** The stored session, or null if there is none or it is malformed or expired. */
export const loadSession = (): Session | null => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null')
    if (!isSession(value)) return null

    const expiry = tokenExpiry(value.token)
    if (expiry !== null && expiry <= Date.now()) {
      clearSession()
      return null
    }
    return value
  } catch {
    return null // corrupted storage: treat as logged out
  }
}

export const saveSession = (session: Session): void => {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export const getToken = (): string | null => loadSession()?.token ?? null
