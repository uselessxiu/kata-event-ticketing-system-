import type { Payment } from '../types/api'
import { request } from './client'

export const payForBooking = (bookingId: string, token: string) =>
  request<Payment>('/payments', { method: 'POST', body: { bookingId, method: 'card', token } })
