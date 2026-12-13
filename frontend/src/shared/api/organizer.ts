import type { AdminBooking, AdminEvent } from '../types/api'
import { request } from './client'

export const listMyEvents = () => request<AdminEvent[]>('/organizer/events')
export const listMyEventBookings = (eventId: string) => request<AdminBooking[]>(`/organizer/events/${eventId}/bookings`)
export const deleteEvent = (id: string) => request<null>(`/events/${id}`, { method: 'DELETE' })
