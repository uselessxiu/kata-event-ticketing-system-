import { randomUUID } from 'node:crypto';

export type BookingStatus = 'confirmed' | 'paid' | 'cancelled';

export interface Booking {
  id: string;
  eventId: string;
  userId: string;
  quantity: number; // positive integer
  totalPrice: number; // event price * quantity, fixed at booking time
  status: BookingStatus;
  createdAt: string;
  cancelledAt?: string;
}

export type NewBooking = Omit<Booking, 'id' | 'createdAt' | 'status' | 'cancelledAt'>;

// In-memory store until the PostgreSQL data layer is added. A Map keeps insertion order,
// which is what "newest first" relies on (timestamps can collide within the same millisecond).
const bookings = new Map<string, Booking>();

export const resetBookings = (): void => {
  bookings.clear();
};

export const createBooking = (input: NewBooking): Booking => {
  const booking: Booking = {
    ...input,
    id: randomUUID(),
    status: 'confirmed',
    createdAt: new Date().toISOString(),
  };
  bookings.set(booking.id, booking);
  return booking;
};

export const findBookingById = (id: string): Booking | undefined => bookings.get(id);

/** A user's bookings, most recent first. */
export const listBookingsByUser = (userId: string): Booking[] =>
  [...bookings.values()].filter((b) => b.userId === userId).reverse();

/** Tickets currently held for an event. Cancelled bookings no longer count, which frees their seats. */
export const countBookedTickets = (eventId: string): number =>
  [...bookings.values()]
    .filter((b) => b.eventId === eventId && b.status !== 'cancelled')
    .reduce((sum, b) => sum + b.quantity, 0);

export const markBookingPaid = (id: string): Booking | undefined => {
  const booking = bookings.get(id);
  if (!booking) return undefined;
  const paid: Booking = { ...booking, status: 'paid' };
  bookings.set(id, paid);
  return paid;
};

export const markBookingCancelled = (id: string): Booking | undefined => {
  const booking = bookings.get(id);
  if (!booking) return undefined;
  const cancelled: Booking = { ...booking, status: 'cancelled', cancelledAt: new Date().toISOString() };
  bookings.set(id, cancelled);
  return cancelled;
};

/** Every booking, most recent first. For admin use. */
export const listAllBookings = (): Booking[] => [...bookings.values()].reverse();
