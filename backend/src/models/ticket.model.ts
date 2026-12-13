import { asc, eq } from 'drizzle-orm';
import { db } from '../db';
import { withoutNulls } from '../db/rows';
import { tickets } from '../db/schema';

export interface Ticket {
  code: string;
  bookingId: string;
  seat: number;
  checkedInAt?: string;
}

const toTicket = (row: typeof tickets.$inferSelect) => withoutNulls<Ticket>(row);

export const listTickets = (bookingId: string): Ticket[] =>
  db.select().from(tickets).where(eq(tickets.bookingId, bookingId)).orderBy(asc(tickets.seat)).all().map(toTicket);

export const createTickets = (rows: Ticket[]): void => {
  db.insert(tickets).values(rows).run();
};

export const findTicket = (code: string): Ticket | undefined => {
  const row = db.select().from(tickets).where(eq(tickets.code, code)).get();
  return row && toTicket(row);
};

export const markCheckedIn = (code: string, at: string): void => {
  db.update(tickets).set({ checkedInAt: at }).where(eq(tickets.code, code)).run();
};

export const countCheckedIn = (bookingId: string): number =>
  listTickets(bookingId).filter((t) => t.checkedInAt).length;
