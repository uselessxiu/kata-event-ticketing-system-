import { AppError } from '../errors/AppError';
import { markBookingPaid } from '../models/booking.model';
import * as paymentModel from '../models/payment.model';
import { Payment, PaymentMethod } from '../models/payment.model';
import * as gateway from './payment-gateway';
import { getUserBooking } from './bookings.service';

interface CreatePaymentInput {
  userId: string;
  bookingId: string;
  method: PaymentMethod;
  token: string;
}

// Bookings with a charge currently in progress. The gateway call is async, so without this two
// simultaneous requests could both pass the "already paid?" check and charge the customer twice.
const inFlight = new Set<string>();

export const createPayment = async ({ userId, bookingId, method, token }: CreatePaymentInput): Promise<Payment> => {
  // Another user's booking is reported as "not found", so its existence isn't revealed.
  const booking = getUserBooking(bookingId, userId);

  // Check and claim must happen with no `await` in between.
  if (booking.status === 'paid' || inFlight.has(bookingId)) {
    throw new AppError('Booking has already been paid', 409);
  }
  inFlight.add(bookingId);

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
    inFlight.delete(bookingId);
  }
};

export const listUserPayments = (userId: string): Payment[] => paymentModel.listPaymentsByUser(userId);

/** Another user's payment is reported as "not found" so its existence isn't revealed. */
export const getUserPayment = (id: string, userId: string): Payment => {
  const payment = paymentModel.findPaymentById(id);
  if (!payment || payment.userId !== userId) throw new AppError('Payment not found', 404);
  return payment;
};
