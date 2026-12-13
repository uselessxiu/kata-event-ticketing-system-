import { randomUUID } from 'node:crypto';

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

// In-memory store until the PostgreSQL data layer is added. Only successful refunds are stored.
// Map insertion order is used for "newest first" because timestamps can collide within a millisecond.
const refunds = new Map<string, Refund>();

export const resetRefunds = (): void => {
  refunds.clear();
};

export const createRefund = (input: NewRefund): Refund => {
  const refund: Refund = { ...input, id: randomUUID(), createdAt: new Date().toISOString() };
  refunds.set(refund.id, refund);
  return refund;
};

export const findRefundById = (id: string): Refund | undefined => refunds.get(id);

export const findRefundByBookingId = (bookingId: string): Refund | undefined =>
  [...refunds.values()].find((r) => r.bookingId === bookingId);

/** Every refund, most recent first. */
export const listRefunds = (): Refund[] => [...refunds.values()].reverse();

/** One customer's refunds, most recent first. */
export const listRefundsByUser = (userId: string): Refund[] =>
  [...refunds.values()].filter((r) => r.userId === userId).reverse();
