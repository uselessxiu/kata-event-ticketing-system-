import type { AuthResponse, User } from '../types/api'
import { request } from './client'

export const login = (email: string, password: string) =>
  request<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } })

export const register = (input: { name: string; email: string; password: string }) =>
  request<AuthResponse>('/auth/register', { method: 'POST', body: { ...input, role: 'customer' } })

export const updateProfile = (changes: { name?: string; currentPassword?: string; newPassword?: string }) =>
  request<User>('/auth/me', { method: 'PATCH', body: changes })
