import type { AccountType, AuthResponse, User } from '../types/api'
import { request } from './client'

export const login = (email: string, password: string, accountType: AccountType) =>
  request<AuthResponse>('/auth/login', { method: 'POST', body: { email, password, accountType } })

export const register = (input: { name: string; email: string; password: string; role: AccountType }) =>
  request<AuthResponse>('/auth/register', { method: 'POST', body: input })

export const updateProfile = (changes: { name?: string; currentPassword?: string; newPassword?: string }) =>
  request<User>('/auth/me', { method: 'PATCH', body: changes })

export const getProfile = () => request<User>('/auth/me')

export const logout = () => request<null>('/auth/logout', { method: 'POST' })

export const forgotPassword = (email: string) =>
  request<{ message: string }>('/auth/forgot-password', { method: 'POST', body: { email } })

export const resetPassword = (token: string, password: string) =>
  request<{ message: string }>('/auth/reset-password', { method: 'POST', body: { token, password } })

export const verifyEmail = (token: string) => request<User>('/auth/verify-email', { method: 'POST', body: { token } })

export const resendVerification = () => request<{ message: string }>('/auth/resend-verification', { method: 'POST' })
