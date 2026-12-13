import { transaction } from '../db';
import { AppError } from '../errors/AppError';
import { razorpayEnabled } from '../config/razorpay';
import { Booking, findBookingById, markBookingPaid } from '../models/booking.model';
import { findEventById, hasStarted } from '../models/event.model';
import * as paymentModel from '../models/payment.model';
import { Payment, PaymentMethod } from '../models/payment.model';
import { getUserBooking } from './bookings.service';
import { tryLock, unlock } from './booking-lock';
import * as gateway from './payment-gateway';
import * as notifications from './notifications.service';

interface CreatePaymentInput {
  userId: string;
  bookingId: string;
  method: PaymentMethod;
  token: string;
}

/** Throws unless money can be taken for this booking right now. */
export const assertPayable = (booking: Booking): void => {
  if (booking.status === 'cancelled') throw new AppError('Booking has been cancelled', 409);
  if (booking.status === 'paid') throw new AppError('Booking has already been paid', 409);
  const event = findEventById(booking.eventId);
  if (event && hasStarted(event)) throw new AppError('This event has already started', 409);
  // A booking is cancelled along with its event, but never take money if that ever slips.
  if (event?.status === 'cancelled') throw new AppError('Event has been cancelled', 409);
};

/** The fake test payment. Real payments go through razorpay-payments.service.ts. */
export const createPayment = async ({ userId, bookingId, method, token }: CreatePaymentInput): Promise<Payment> => {
  if (razorpayEnabled()) throw new AppError('Test payments are disabled. Pay with Razorpay.', 409);
  // Otherwise anyone could get free tickets from a live site that is missing its keys.
  if (process.env.NODE_ENV === 'production') throw new AppError('Online payments are not configured', 503);

  // Another user's booking is reported as "not found", so its existence isn't revealed.
  const booking = getUserBooking(bookingId, userId);
  assertPayable(booking);

  // Check and lock happen with no `await` in between. Also blocks paying while a cancel is running.
  if (!tryLock(bookingId)) throw new AppError('Another operation on this booking is in progress', 409);

  try {
    // The amount comes from the booking, never from the request.
    const result = await gateway.charge({ amount: booking.totalPrice, currency: 'INR', token });
    if (!result.ok) throw new AppError('Payment was declined', 402);

    const payment = transaction(() => {
      const payment = paymentModel.createPayment({
        bookingId,
        userId,
        amount: booking.totalPrice,
        currency: 'INR',
        method,
        status: 'succeeded',
      });
      markBookingPaid(bookingId);
      return payment;
    });
    notifications.bookingConfirmed(findBookingById(bookingId)!);
    return payment;
  } finally {
    unlock(bookingId);
  }
};

export const listUserPayments = (userId: string): Payment[] => paymentModel.listPaymentsByUser(userId);

/** Another user's payment is reported as "not found" so its existence isn't revealed. */
export const getUserPayment = (id: string, userId: string): Payment => {
  const payment = paymentModel.findPaymentById(id);
  if (!payment || payment.userId !== userId) throw new AppError('Payment not found', 404);
  return payment;
};
