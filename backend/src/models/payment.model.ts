export type PaymentMethod = 'card' | 'wallet';
export type PaymentStatus = 'succeeded';

export interface Payment {
  id: string;
  bookingId: string;
  userId: string;
  amount: number; // taken from the booking, never from the client
  currency: 'USD';
  method: PaymentMethod;
  status: PaymentStatus;
  createdAt: string;
}

export type NewPayment = Omit<Payment, 'id' | 'createdAt'>;

// TDD scaffold: the in-memory store exists, the behaviour does not.
// Keep access behind these functions so a Postgres repository can replace this file later.
// Note: the payment *token* from the provider is deliberately not part of this model.
const payments = new Map<string, Payment>();

export const resetPayments = (): void => {
  payments.clear();
};

export const createPayment = (_input: NewPayment): Payment => {
  throw new Error('Not implemented: createPayment');
};

export const findPaymentById = (_id: string): Payment | undefined => {
  throw new Error('Not implemented: findPaymentById');
};

export const findPaymentByBookingId = (_bookingId: string): Payment | undefined => {
  throw new Error('Not implemented: findPaymentByBookingId');
};

export const listPaymentsByUser = (_userId: string): Payment[] => {
  throw new Error('Not implemented: listPaymentsByUser');
};
