// Shapes returned by the backend. Keep in sync with backend/src/models.

export type UserRole = 'customer' | 'organizer' | 'admin'

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
}

export interface AuthResponse {
  user: User
  token: string
}

export interface EventItem {
  id: string
  title: string
  description?: string
  category?: string
  location: string
  date: string // ISO 8601
  price: number
  capacity: number
  createdBy: string
  createdAt: string
}

export interface EventFilters {
  q?: string
  category?: string
  location?: string
  minPrice?: string
  maxPrice?: string
  from?: string
  to?: string
}

export type BookingStatus = 'confirmed' | 'paid' | 'cancelled'

export interface Booking {
  id: string
  eventId: string
  userId: string
  quantity: number
  totalPrice: number
  status: BookingStatus
  createdAt: string
  cancelledAt?: string
}

export interface Payment {
  id: string
  bookingId: string
  userId: string
  amount: number
  currency: 'USD'
  method: 'card' | 'wallet'
  status: 'succeeded' | 'refunded'
  createdAt: string
  refundedAt?: string
}
