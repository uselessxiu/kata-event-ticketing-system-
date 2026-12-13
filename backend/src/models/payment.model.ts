import { randomUUID } from 'node:crypto';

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

// In-memory store until the PostgreSQL data layer is added. Only successful payments are stored,
// so "a payment exists for this booking" means "this booking has been paid".
// The provider token is deliberately not part of this model: it is used once and never kept.
const payments = new Map<string, Payment>();

export const resetPayments = (): void => {
  payments.clear();
};

export const createPayment = (input: NewPayment): Payment => {
  const payment: Payment = { ...input, id: randomUUID(), createdAt: new Date().toISOString() };
  payments.set(payment.id, payment);
  return payment;
};

export const findPaymentByProviderId = (providerPaymentId: string): Payment | undefined =>
  [...payments.values()].find((p) => p.providerPaymentId === providerPaymentId);

export const findPaymentById = (id: string): Payment | undefined => payments.get(id);

export const findPaymentByBookingId = (bookingId: string): Payment | undefined =>
  [...payments.values()].find((p) => p.bookingId === bookingId);

/** A user's payments, most recent first (insertion order, since timestamps can collide). */
export const listPaymentsByUser = (userId: string): Payment[] =>
  [...payments.values()].filter((p) => p.userId === userId).reverse();

export const markPaymentRefunded = (id: string): Payment | undefined => {
  const payment = payments.get(id);
  if (!payment) return undefined;
  const refunded: Payment = { ...payment, status: 'refunded', refundedAt: new Date().toISOString() };
  payments.set(id, refunded);
  return refunded;
};

export const listAllPayments = (): Payment[] => [...payments.values()].reverse();
