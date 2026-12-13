import type { Booking } from '../types/api'
import { request } from './client'

export const createBooking = (eventId: string, quantity: number) =>
  request<Booking>('/bookings', { method: 'POST', body: { eventId, quantity } })

export const listMyBookings = () => request<Booking[]>('/bookings')

export const cancelBooking = (id: string) => request<Booking>(`/bookings/${id}/cancel`, { method: 'POST' })
