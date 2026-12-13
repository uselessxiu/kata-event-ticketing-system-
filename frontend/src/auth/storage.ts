import type { User } from '../types/api'

const KEY = 'ticketing.session'

export interface Session {
  token: string
  user: User
}

export const loadSession = (): Session | null => {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null // corrupted storage: treat as logged out
  }
}

export const saveSession = (session: Session): void => {
  localStorage.setItem(KEY, JSON.stringify(session))
}

export const clearSession = (): void => {
  localStorage.removeItem(KEY)
}

export const getToken = (): string | null => loadSession()?.token ?? null
