import type { Booking, BookingDetails } from '../types/api'
import { request } from './client'

export const createBooking = (eventId: string, quantity: number) =>
  request<Booking>('/bookings', { method: 'POST', body: { eventId, quantity } })

export const listMyBookings = () => request<BookingDetails[]>('/bookings')

export const cancelBooking = (id: string) => request<BookingDetails>(`/bookings/${id}/cancel`, { method: 'POST' })

export const getBooking = (id: string) => request<BookingDetails>(`/bookings/${id}`)
