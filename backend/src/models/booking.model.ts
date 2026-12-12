export type BookingStatus = 'confirmed';

export interface Booking {
  id: string;
  eventId: string;
  userId: string;
  quantity: number; // positive integer
  totalPrice: number; // event price * quantity at time of booking
  status: BookingStatus;
  createdAt: string;
}

export type NewBooking = Omit<Booking, 'id' | 'createdAt'>;

// TDD scaffold: the in-memory store exists, the behaviour does not.
// Keep access behind these functions so a Postgres repository can replace this file later.
const bookings = new Map<string, Booking>();

export const resetBookings = (): void => {
  bookings.clear();
};

export const createBooking = (_input: NewBooking): Booking => {
  throw new Error('Not implemented: createBooking');
};

export const findBookingById = (_id: string): Booking | undefined => {
  throw new Error('Not implemented: findBookingById');
};

export const listBookingsByUser = (_userId: string): Booking[] => {
  throw new Error('Not implemented: listBookingsByUser');
};

/** Total tickets already booked for an event (used to enforce capacity). */
export const countBookedTickets = (_eventId: string): number => {
  throw new Error('Not implemented: countBookedTickets');
};
