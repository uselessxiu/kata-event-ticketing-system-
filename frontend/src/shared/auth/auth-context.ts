import { createContext } from 'react'
import type { User, UserRole } from '../types/api'

export interface AuthContextValue {
  user: User | null
  isAuthenticated: boolean
  isAdmin: boolean
  hasRole: (...roles: UserRole[]) => boolean
  /** True after the session ended on its own (expired or rejected), until the next login. */
  sessionExpired: boolean
  login: (email: string, password: string) => Promise<void>
  register: (input: { name: string; email: string; password: string }) => Promise<void>
  logout: () => void
  /** Replaces the stored user after a profile change. */
  updateUser: (user: User) => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
