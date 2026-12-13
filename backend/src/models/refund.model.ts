export type RefundStatus = 'succeeded';

export interface Refund {
  id: string;
  paymentId: string;
  bookingId: string;
  userId: string; // the customer who is being refunded (the booking owner)
  amount: number; // always the full payment amount
  currency: 'USD';
  reason?: string;
  status: RefundStatus;
  createdAt: string;
}

export type NewRefund = Omit<Refund, 'id' | 'createdAt'>;

// TDD scaffold: the in-memory store exists, the behaviour does not.
// Keep access behind these functions so a Postgres repository can replace this file later.
const refunds = new Map<string, Refund>();

export const resetRefunds = (): void => {
  refunds.clear();
};

export const createRefund = (_input: NewRefund): Refund => {
  throw new Error('Not implemented: createRefund');
};

export const findRefundById = (_id: string): Refund | undefined => {
  throw new Error('Not implemented: findRefundById');
};

export const findRefundByBookingId = (_bookingId: string): Refund | undefined => {
  throw new Error('Not implemented: findRefundByBookingId');
};

export const listRefunds = (): Refund[] => {
  throw new Error('Not implemented: listRefunds');
};

export const listRefundsByUser = (_userId: string): Refund[] => {
  throw new Error('Not implemented: listRefundsByUser');
};
