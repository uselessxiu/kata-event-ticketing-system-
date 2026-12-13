import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as authApi from '../api/auth'
import { setUnauthorizedHandler } from '../api/client'
import type { AuthResponse } from '../types/api'
import { AuthContext, type AuthContextValue } from './auth-context'
import { clearSession, loadSession, saveSession } from './storage'

export function AuthProvider({ children }: { children: ReactNode }) {
  // Restore the session on first load so a page refresh keeps the user logged in.
  const [session, setSession] = useState(loadSession)

  const startSession = useCallback(({ user, token }: AuthResponse) => {
    saveSession({ user, token })
    setSession({ user, token })
  }, [])

  const logout = useCallback(() => {
    clearSession()
    setSession(null)
  }, [])

  // An expired or rejected token anywhere in the app logs the user out.
  useEffect(() => {
    setUnauthorizedHandler(logout)
    return () => setUnauthorizedHandler(null)
  }, [logout])

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      isAuthenticated: session !== null,
      login: async (email, password) => startSession(await authApi.login(email, password)),
      register: async (input) => startSession(await authApi.register(input)),
      logout,
    }),
    [session, startSession, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
