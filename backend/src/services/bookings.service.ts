import { AppError } from '../errors/AppError';
import * as bookingModel from '../models/booking.model';
import { Booking } from '../models/booking.model';
import { findEventById } from '../models/event.model';
import { findPaymentByBookingId, markPaymentRefunded } from '../models/payment.model';
import { tryLock, unlock } from './booking-lock';
import * as gateway from './payment-gateway';

interface CreateBookingInput {
  userId: string;
  eventId: string;
  quantity: number;
}

const roundMoney = (amount: number): number => Math.round(amount * 100) / 100;

/**
 * The capacity check and the insert below run synchronously with no `await` between them, so two
 * simultaneous requests cannot both pass the check (Node runs one at a time). With a real database
 * this must become a transaction (e.g. lock the event row) to keep the same guarantee.
 */
export const createBooking = ({ userId, eventId, quantity }: CreateBookingInput): Booking => {
  const event = findEventById(eventId);
  if (!event) throw new AppError('Event not found', 404);

  const remaining = event.capacity - bookingModel.countBookedTickets(eventId);
  if (remaining <= 0) throw new AppError('Event is sold out', 409);
  if (quantity > remaining) {
    throw new AppError(`Only ${remaining} ticket${remaining === 1 ? '' : 's'} remaining`, 409);
  }

  return bookingModel.createBooking({
    userId,
    eventId,
    quantity,
    totalPrice: roundMoney(event.price * quantity),
  });
};

export const listUserBookings = (userId: string): Booking[] => bookingModel.listBookingsByUser(userId);

/** Another user's booking is reported as "not found" so its existence isn't revealed. */
export const getUserBooking = (id: string, userId: string): Booking => {
  const booking = bookingModel.findBookingById(id);
  if (!booking || booking.userId !== userId) throw new AppError('Booking not found', 404);
  return booking;
};

/**
 * Cancels a booking: frees its seats and, if it was paid, refunds the payment first.
 * If the refund fails nothing changes, so the customer is never left cancelled-but-unrefunded.
 */
export const cancelBooking = async (id: string, userId: string): Promise<Booking> => {
  const booking = getUserBooking(id, userId);

  if (booking.status === 'cancelled') throw new AppError('Booking is already cancelled', 409);

  // Check and lock happen with no `await` in between, so concurrent cancels (or a payment) can't overlap.
  if (!tryLock(id)) throw new AppError('Another operation on this booking is in progress', 409);

  try {
    if (booking.status === 'paid') {
      const payment = findPaymentByBookingId(id);
      if (payment && payment.status === 'succeeded') {
        const result = await gateway.refund({
          paymentId: payment.id,
          amount: payment.amount,
          currency: payment.currency,
        });
        if (!result.ok) throw new AppError('Refund failed; the booking was not cancelled', 502);
        markPaymentRefunded(payment.id);
      }
    }
    return bookingModel.markBookingCancelled(id)!;
  } finally {
    unlock(id);
  }
};
