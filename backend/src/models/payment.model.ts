import { randomUUID } from 'node:crypto';
import { desc, eq, sql, SQL } from 'drizzle-orm';
import { db } from '../db';
import { withoutNulls } from '../db/rows';
import { payments } from '../db/schema';

export type PaymentMethod = 'card' | 'wallet' | 'upi' | 'netbanking' | 'other';
export type PaymentStatus = 'succeeded' | 'refunded';

export interface Payment {
  id: string;
  bookingId: string;
  userId: string;
  amount: number; // taken from the booking, never from the client
  currency: 'INR';
  /** Razorpay payment id. Absent for test payments. */
  providerPaymentId?: string;
  method: PaymentMethod;
  status: PaymentStatus;
  createdAt: string;
  refundedAt?: string;
}

export type NewPayment = Omit<Payment, 'id' | 'createdAt' | 'refundedAt'>;

// Only successful payments are stored, so "a payment exists for this booking" means "it was paid".
// The provider token is deliberately not part of this model: it is used once and never kept.
const toPayment = (row: typeof payments.$inferSelect) => withoutNulls<Payment>(row);
const NEWEST_FIRST = desc(sql`rowid`); // insertion order: timestamps can collide

const findOne = (condition: SQL): Payment | undefined => {
  const row = db.select().from(payments).where(condition).get();
  return row && toPayment(row);
};

export const resetPayments = (): void => {
  db.delete(payments).run();
};

export const createPayment = (input: NewPayment): Payment => {
  const payment: Payment = { ...input, id: randomUUID(), createdAt: new Date().toISOString() };
  db.insert(payments).values(payment).run();
  return payment;
};

export const findPaymentByProviderId = (providerPaymentId: string): Payment | undefined =>
  findOne(eq(payments.providerPaymentId, providerPaymentId));

export const findPaymentById = (id: string): Payment | undefined => findOne(eq(payments.id, id));

export const findPaymentByBookingId = (bookingId: string): Payment | undefined =>
  findOne(eq(payments.bookingId, bookingId));

/** A user's payments, most recent first. */
export const listPaymentsByUser = (userId: string): Payment[] =>
  db.select().from(payments).where(eq(payments.userId, userId)).orderBy(NEWEST_FIRST).all().map(toPayment);

export const markPaymentRefunded = (id: string): Payment | undefined => {
  db.update(payments)
    .set({ status: 'refunded', refundedAt: new Date().toISOString() })
    .where(eq(payments.id, id))
    .run();
  return findPaymentById(id);
};

export const listAllPayments = (): Payment[] =>
  db.select().from(payments).orderBy(NEWEST_FIRST).all().map(toPayment);
