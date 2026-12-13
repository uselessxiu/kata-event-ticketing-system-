import { eq } from 'drizzle-orm';
import { db } from '../db';
import { withoutNulls } from '../db/rows';
import { tickets } from '../db/schema';

export interface Ticket {
  code: string;
  bookingId: string;
  checkedInAt?: string;
}

const toTicket = (row: typeof tickets.$inferSelect) => withoutNulls<Ticket>(row);

export const findTicketByBooking = (bookingId: string): Ticket | undefined => {
  const row = db.select().from(tickets).where(eq(tickets.bookingId, bookingId)).get();
  return row && toTicket(row);
};

export const createTicket = (ticket: Ticket): void => {
  db.insert(tickets).values(ticket).run();
};

export const findTicket = (code: string): Ticket | undefined => {
  const row = db.select().from(tickets).where(eq(tickets.code, code)).get();
  return row && toTicket(row);
};

export const markCheckedIn = (code: string, at: string): void => {
  db.update(tickets).set({ checkedInAt: at }).where(eq(tickets.code, code)).run();
};

export const isCheckedIn = (bookingId: string): boolean => !!findTicketByBooking(bookingId)?.checkedInAt;
