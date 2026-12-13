import type {
  AdminBooking,
  AdminEvent,
  CancellationSummary,
  CheckInResult,
  EventInput,
  EventItem,
  EventStatus,
  PlatformStats,
  Refund,
} from '../types/api'
import { request } from './client'

export const getStats = () => request<PlatformStats>('/admin/stats')
export const listAllEvents = () => request<AdminEvent[]>('/admin/events')
export const listAllBookings = (eventId?: string) => request<AdminBooking[]>('/admin/bookings', { query: { eventId } })

export const createEvent = (input: EventInput & { status: 'draft' | 'published' }) =>
  request<EventItem>('/events', { method: 'POST', body: input })

export const updateEvent = (id: string, changes: Partial<EventInput> & { status?: EventStatus }) =>
  request<EventItem & { cancellation?: CancellationSummary }>(`/events/${id}`, { method: 'PATCH', body: changes })

export const addSeats = (id: string, seats: number) =>
  request<EventItem>(`/events/${id}/add-seats`, { method: 'POST', body: { seats } })

export const listRefunds = () => request<Refund[]>('/refunds')
export const refundBooking = (bookingId: string, reason: string) =>
  request<Refund>('/refunds', { method: 'POST', body: { bookingId, reason } })

export const checkIn = (code: string) => request<CheckInResult>('/admin/check-in', { method: 'POST', body: { code } })
