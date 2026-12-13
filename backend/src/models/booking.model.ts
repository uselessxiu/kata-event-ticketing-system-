import { randomUUID } from 'node:crypto';
import { and, desc, eq, lte, ne, sql } from 'drizzle-orm';
import { db } from '../db';
import { withoutNulls } from '../db/rows';
import { bookings } from '../db/schema';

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
  expired?: boolean; // cancelled because it was not paid in time
}

export type NewBooking = Omit<Booking, 'id' | 'createdAt' | 'status' | 'cancelledAt' | 'expired'>;

const toBooking = (row: typeof bookings.$inferSelect) => withoutNulls<Booking>(row);
const NEWEST_FIRST = desc(sql`rowid`); // insertion order: timestamps can collide

export const resetBookings = (): void => {
  db.delete(bookings).run();
};

export const createBooking = (input: NewBooking): Booking => {
  const booking: Booking = {
    ...input,
    id: randomUUID(),
    status: 'confirmed',
    createdAt: new Date().toISOString(),
  };
  db.insert(bookings).values(booking).run();
  return booking;
};

export const findBookingById = (id: string): Booking | undefined => {
  const row = db.select().from(bookings).where(eq(bookings.id, id)).get();
  return row && toBooking(row);
};

/** A user's bookings, most recent first. */
export const listBookingsByUser = (userId: string): Booking[] =>
  db.select().from(bookings).where(eq(bookings.userId, userId)).orderBy(NEWEST_FIRST).all().map(toBooking);

/** Tickets a user is holding without having paid. */
export const countUnpaidTickets = (userId: string): number =>
  db
    .select({ total: sql<number>`coalesce(sum(${bookings.quantity}), 0)` })
    .from(bookings)
    .where(and(eq(bookings.userId, userId), eq(bookings.status, 'confirmed')))
    .get()!.total;

/** Tickets currently held for an event. Cancelled bookings no longer count, which frees their seats. */
export const countBookedTickets = (eventId: string): number =>
  db
    .select({ total: sql<number>`coalesce(sum(${bookings.quantity}), 0)` })
    .from(bookings)
    .where(and(eq(bookings.eventId, eventId), ne(bookings.status, 'cancelled')))
    .get()!.total;

export const markBookingPaid = (id: string): Booking | undefined => {
  db.update(bookings).set({ status: 'paid' }).where(eq(bookings.id, id)).run();
  return findBookingById(id);
};

export const markBookingCancelled = (id: string): Booking | undefined => {
  db.update(bookings)
    .set({ status: 'cancelled', cancelledAt: new Date().toISOString() })
    .where(eq(bookings.id, id))
    .run();
  return findBookingById(id);
};

/** Unpaid bookings made at or before `cutoff`. */
export const listUnpaidBookingsMadeBy = (cutoff: string): Booking[] =>
  db
    .select()
    .from(bookings)
    .where(and(eq(bookings.status, 'confirmed'), lte(bookings.createdAt, cutoff)))
    .all()
    .map(toBooking);

export const markBookingExpired = (id: string): void => {
  db.update(bookings)
    .set({ status: 'cancelled', cancelledAt: new Date().toISOString(), expired: true })
    .where(eq(bookings.id, id))
    .run();
};

/** Every booking, most recent first. For admin use. */
export const listAllBookings = (): Booking[] =>
  db.select().from(bookings).orderBy(NEWEST_FIRST).all().map(toBooking);
