import { AppError } from '../errors/AppError';
import { markBookingPaid } from '../models/booking.model';
import { findEventById, hasStarted } from '../models/event.model';
import * as paymentModel from '../models/payment.model';
import { Payment, PaymentMethod } from '../models/payment.model';
import { getUserBooking } from './bookings.service';
import { tryLock, unlock } from './booking-lock';
import * as gateway from './payment-gateway';

interface CreatePaymentInput {
  userId: string;
  bookingId: string;
  method: PaymentMethod;
  token: string;
}

export const createPayment = async ({ userId, bookingId, method, token }: CreatePaymentInput): Promise<Payment> => {
  // Another user's booking is reported as "not found", so its existence isn't revealed.
  const booking = getUserBooking(bookingId, userId);

  if (booking.status === 'cancelled') throw new AppError('Booking has been cancelled', 409);
  if (booking.status === 'paid') throw new AppError('Booking has already been paid', 409);
  const event = findEventById(booking.eventId);
  if (event && hasStarted(event)) throw new AppError('This event has already started', 409);

  // Check and lock happen with no `await` in between. Also blocks paying while a cancel is running.
  if (!tryLock(bookingId)) throw new AppError('Another operation on this booking is in progress', 409);

  try {
    // The amount comes from the booking, never from the request.
    const result = await gateway.charge({ amount: booking.totalPrice, currency: 'USD', token });
    if (!result.ok) throw new AppError('Payment was declined', 402);

    const payment = paymentModel.createPayment({
      bookingId,
      userId,
      amount: booking.totalPrice,
      currency: 'USD',
      method,
      status: 'succeeded',
    });
    markBookingPaid(bookingId);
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
