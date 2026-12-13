import type { EventFilters, EventItem } from '../types/api'
import { request } from './client'

export const listEvents = (filters: EventFilters = {}) => request<EventItem[]>('/events', { query: { ...filters } })

export const getEvent = (id: string) => request<EventItem>(`/events/${id}`)
