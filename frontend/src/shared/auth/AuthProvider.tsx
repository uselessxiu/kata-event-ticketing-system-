import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as authApi from '../api/auth'
import { setUnauthorizedHandler } from '../api/client'
import type { AuthResponse, User } from '../types/api'
import { AuthContext, type AuthContextValue } from './auth-context'
import { clearSession, loadSession, saveSession, SESSION_KEY, tokenExpiry } from './storage'

const MAX_TIMEOUT = 2 ** 31 - 1

/** One session for the whole app, shared by the user and admin areas. */
export function AuthProvider({ children }: { children: ReactNode }) {
  // Restore the session on first load so a page refresh keeps the user logged in.
  const [session, setSession] = useState(loadSession)
  const [sessionExpired, setSessionExpired] = useState(false)

  const startSession = useCallback(({ user, token }: AuthResponse) => {
    saveSession({ user, token })
    setSession({ user, token })
    setSessionExpired(false)
  }, [])

  const updateUser = useCallback((user: User) => {
    setSession((current) => {
      if (!current) return current
      saveSession({ ...current, user })
      return { ...current, user }
    })
  }, [])

  const logout = useCallback(() => {
    clearSession()
    setSession(null)
    setSessionExpired(false)
  }, [])

  const expire = useCallback(() => {
    clearSession()
    setSession(null)
    setSessionExpired(true)
  }, [])

  // The server rejected the token.
  useEffect(() => {
    setUnauthorizedHandler(expire)
    return () => setUnauthorizedHandler(null)
  }, [expire])

  // The token reaches its expiry time while the app is open.
  useEffect(() => {
    const expiry = session ? tokenExpiry(session.token) : null
    if (expiry === null) return
    const timer = setTimeout(expire, Math.min(expiry - Date.now(), MAX_TIMEOUT))
    return () => clearTimeout(timer)
  }, [session, expire])

  // Logging in or out in another tab applies here too.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SESSION_KEY || e.key === null) setSession(loadSession())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const value = useMemo<AuthContextValue>(() => {
    const user = session?.user ?? null
    return {
      user,
      isAuthenticated: user !== null,
      isAdmin: user?.role === 'admin',
      hasRole: (...roles) => user !== null && roles.includes(user.role),
      sessionExpired,
      login: async (email, password) => startSession(await authApi.login(email, password)),
      register: async (input) => startSession(await authApi.register(input)),
      logout,
      updateUser,
    }
  }, [session, sessionExpired, startSession, logout, updateUser])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
