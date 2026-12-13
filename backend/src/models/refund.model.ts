import { randomUUID } from 'node:crypto';
import { desc, eq, sql, SQL } from 'drizzle-orm';
import { db } from '../db';
import { withoutNulls } from '../db/rows';
import { refunds } from '../db/schema';

export type RefundStatus = 'succeeded';

export interface Refund {
  id: string;
  paymentId: string;
  bookingId: string;
  userId: string; // the customer who is being refunded (the booking owner)
  amount: number; // always the full payment amount
  currency: 'INR';
  reason?: string;
  status: RefundStatus;
  createdAt: string;
}

export type NewRefund = Omit<Refund, 'id' | 'createdAt'>;

// Only successful refunds are stored.
const toRefund = (row: typeof refunds.$inferSelect) => withoutNulls<Refund>(row);
const NEWEST_FIRST = desc(sql`rowid`); // insertion order: timestamps can collide

const findOne = (condition: SQL): Refund | undefined => {
  const row = db.select().from(refunds).where(condition).get();
  return row && toRefund(row);
};

export const resetRefunds = (): void => {
  db.delete(refunds).run();
};

export const createRefund = (input: NewRefund): Refund => {
  const id = randomUUID();
  db.insert(refunds)
    .values({ ...input, id, createdAt: new Date().toISOString() })
    .run();
  return findRefundById(id)!;
};

export const findRefundById = (id: string): Refund | undefined => findOne(eq(refunds.id, id));

export const findRefundByBookingId = (bookingId: string): Refund | undefined =>
  findOne(eq(refunds.bookingId, bookingId));

/** Every refund, most recent first. */
export const listRefunds = (): Refund[] => db.select().from(refunds).orderBy(NEWEST_FIRST).all().map(toRefund);

/** One customer's refunds, most recent first. */
export const listRefundsByUser = (userId: string): Refund[] =>
  db.select().from(refunds).where(eq(refunds.userId, userId)).orderBy(NEWEST_FIRST).all().map(toRefund);
