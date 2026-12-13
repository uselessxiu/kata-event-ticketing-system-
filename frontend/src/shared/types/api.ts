// Shapes returned by the backend. Keep in sync with backend/src/models.

export type UserRole = 'customer' | 'organizer' | 'admin'

/** What a person picks when signing up or logging in. */
export type AccountType = Exclude<UserRole, 'admin'>

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
  emailVerified?: boolean
  /** The number a user or organizer is known by. Admins have none. */
  accountId?: number
}

export interface AuthResponse {
  user: User
  token: string
}

export type EventStatus = 'draft' | 'published' | 'cancelled'

export interface EventItem {
  id: string
  /** The unique "Event ID" people see. */
  eventNumber: number
  code: string
  title: string
  description?: string
  category?: string
  location: string
  date: string // ISO 8601
  price: number
  capacity: number
  status: EventStatus
  /** Sent by the public event endpoints. */
  ticketsRemaining?: number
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
  /** Cancelled because it was not paid in time. */
  expired?: boolean
}

export type PaymentMethod = 'card' | 'wallet' | 'upi' | 'netbanking' | 'other'

export interface Payment {
  id: string
  bookingId: string
  userId: string
  amount: number
  currency: 'INR'
  method: PaymentMethod
  status: 'succeeded' | 'refunded'
  createdAt: string
  refundedAt?: string
}

export interface EventInput {
  title: string
  code?: string
  description: string
  category: string
  location: string
  date: string
  price: number
  capacity: number
}

export interface AdminEvent extends EventItem {
  ticketsBooked: number
  ticketsPaid: number
  revenue: number
}

export interface AdminBooking extends Booking {
  userName: string
  userEmail: string
  userAccountId?: number
  eventTitle: string
  checkedIn: number
}

export interface PlatformStats {
  events: Record<EventStatus, number>
  ticketsBooked: number
  ticketsPaid: number
  revenue: number
  refunded: number
}

export interface CancellationSummary {
  cancelled: number
  refunded: number
  failed: number
}

export interface Refund {
  id: string
  bookingId: string
  userId: string
  amount: number
  reason?: string
  createdAt: string
}

export type PaymentState = 'unpaid' | 'paid' | 'free' | 'refunded' | 'refund_pending'

export interface BookingDetails extends Booking {
  event?: Pick<EventItem, 'id' | 'eventNumber' | 'title' | 'location' | 'date' | 'status'>
  paymentStatus: PaymentState
  /** When an unpaid booking loses its seats. */
  payBy?: string
  refund: { id: string; amount: number; reason?: string; createdAt: string } | null
  canCancel: boolean
}

export interface CheckoutOrder {
  keyId: string
  orderId: string
  amount: number // paise
  currency: 'INR'
}

export interface Ticket {
  code: string
  /** How many people this one code admits. */
  seats: number
  checkedInAt?: string
}

export interface CheckInResult {
  code: string
  checkedInAt: string
  seats: number
  name: string
  eventTitle: string
  eventNumber: number
}
