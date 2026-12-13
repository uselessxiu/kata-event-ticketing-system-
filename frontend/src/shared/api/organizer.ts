import type { AdminBooking, AdminEvent, CheckInResult } from '../types/api'
import { request } from './client'

export const listMyEvents = () => request<AdminEvent[]>('/organizer/events')
export const listMyEventBookings = (eventId: string) => request<AdminBooking[]>(`/organizer/events/${eventId}/bookings`)
export const deleteEvent = (id: string) => request<null>(`/events/${id}`, { method: 'DELETE' })
export const checkInMyEvent = (code: string) => request<CheckInResult>('/organizer/check-in', { method: 'POST', body: { code } })
