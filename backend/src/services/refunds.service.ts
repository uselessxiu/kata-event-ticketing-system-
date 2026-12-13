import { transaction } from '../db';
import { AppError } from '../errors/AppError';
import { findBookingById, markBookingCancelled } from '../models/booking.model';
import { Payment, findPaymentByBookingId, markPaymentRefunded } from '../models/payment.model';
import * as refundModel from '../models/refund.model';
import { Refund } from '../models/refund.model';
import { tryLock, unlock } from './booking-lock';
import * as gateway from './payment-gateway';
import * as notifications from './notifications.service';

/**
 * Refunds a payment in full: asks the gateway, then records the refund and marks the payment.
 * The caller must already hold the booking lock. If the gateway refuses, nothing is recorded.
 * Shared by the admin refund endpoint and by cancelling a paid booking.
 */
export const issueRefund = async (payment: Payment, reason?: string): Promise<Refund> => {
  const result = await gateway.refund({
    paymentId: payment.id,
    amount: payment.amount,
    currency: payment.currency,
    providerPaymentId: payment.providerPaymentId,
  });
  if (!result.ok) throw new AppError('Refund could not be processed', 502);

  // The money is back, so record it all at once: refund, payment and the freed booking.
  return transaction(() => {
    markPaymentRefunded(payment.id);
    const refund = refundModel.createRefund({
      paymentId: payment.id,
      bookingId: payment.bookingId,
      userId: payment.userId,
      amount: payment.amount,
      currency: payment.currency,
      reason,
      status: 'succeeded',
    });
    markBookingCancelled(payment.bookingId);
    return refund;
  });
};

/**
 * Admin refund: refunds the booking's payment in full and cancels the booking, freeing its seats.
 * Admins act on any customer's booking, so there is no ownership check here.
 */
export const refundBooking = async (bookingId: string, reason?: string): Promise<Refund> => {
  const booking = findBookingById(bookingId);
  if (!booking) throw new AppError('Booking not found', 404);

  if (booking.status === 'cancelled') throw new AppError('Booking is already cancelled or refunded', 409);
  if (booking.status !== 'paid') throw new AppError('Booking has not been paid, so there is nothing to refund', 409);

  // Check and lock happen with no `await` in between, so concurrent refunds/cancels can't overlap.
  if (!tryLock(bookingId)) throw new AppError('Another operation on this booking is in progress', 409);

  try {
    const payment = findPaymentByBookingId(bookingId);
    if (!payment || payment.status !== 'succeeded') throw new AppError('No payment available to refund', 409);

    const refund = await issueRefund(payment, reason);
    notifications.bookingCancelled(findBookingById(bookingId)!);
    return refund;
  } finally {
    unlock(bookingId);
  }
};

export const listRefundsFor = (user: { id: string; role: string }): Refund[] =>
  user.role === 'admin' ? refundModel.listRefunds() : refundModel.listRefundsByUser(user.id);

/** Admins can see any refund; customers only their own. Others get "not found" so existence isn't revealed. */
export const getRefundFor = (id: string, user: { id: string; role: string }): Refund => {
  const refund = refundModel.findRefundById(id);
  if (!refund || (user.role !== 'admin' && refund.userId !== user.id)) {
    throw new AppError('Refund not found', 404);
  }
  return refund;
};
