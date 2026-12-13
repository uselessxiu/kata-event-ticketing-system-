import { env } from '../config/env';
import { AppError } from '../errors/AppError';
import * as bookingModel from '../models/booking.model';
import { Booking } from '../models/booking.model';
import { findEventById, hasStarted } from '../models/event.model';
import { findRefundByBookingId } from '../models/refund.model';
import { findPaymentByBookingId } from '../models/payment.model';
import { isCheckedIn } from '../models/ticket.model';
import { tryLock, unlock } from './booking-lock';
import * as notifications from './notifications.service';
import { issueRefund } from './refunds.service';

interface CreateBookingInput {
  userId: string;
  eventId: string;
  quantity: number;
}

const roundMoney = (amount: number): number => Math.round(amount * 100) / 100;

const holdMs = () => env.bookingHoldMinutes * 60 * 1000;

/**
 * The capacity check and the insert below run synchronously with no `await` between them, so two
 * simultaneous requests cannot both pass the check (Node runs one at a time). With a real database
 * this must become a transaction (e.g. lock the event row) to keep the same guarantee.
 */
export const createBooking = ({ userId, eventId, quantity }: CreateBookingInput): Booking => {
  const event = findEventById(eventId);
  // Drafts are not public, so they are reported as missing.
  if (!event || event.status === 'draft') throw new AppError('Event not found', 404);
  if (event.status === 'cancelled') throw new AppError('Event has been cancelled', 409);
  if (hasStarted(event)) throw new AppError('This event has already started', 409);

  const remaining = event.capacity - bookingModel.countBookedTickets(eventId);
  if (remaining <= 0) throw new AppError('Event is sold out', 409);
  if (quantity > remaining) {
    throw new AppError(`Only ${remaining} ticket${remaining === 1 ? '' : 's'} remaining`, 409);
  }

  // Otherwise one person could hold every seat without ever paying, again and again.
  const totalPrice = roundMoney(event.price * quantity);
  if (totalPrice > 0 && bookingModel.countUnpaidTickets(userId) + quantity > env.maxUnpaidTickets) {
    throw new AppError(
      `You can hold at most ${env.maxUnpaidTickets} unpaid tickets. Pay for or cancel a booking first.`,
      409,
    );
  }

  const booking = bookingModel.createBooking({
    userId,
    eventId,
    quantity,
    totalPrice,
  });
  if (booking.totalPrice > 0) return booking;
  // Nothing to pay, so it is confirmed straight away.
  const confirmed = bookingModel.markBookingPaid(booking.id)!;
  notifications.bookingConfirmed(confirmed);
  return confirmed;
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
  const event = findEventById(booking.eventId);
  if (event && hasStarted(event)) {
    throw new AppError('Bookings cannot be cancelled once the event has started', 409);
  }
  // Doors can open early; a ticket that has been used can't be refunded by its holder.
  if (isCheckedIn(id)) throw new AppError('The ticket for this booking has already been checked in', 409);

  // Check and lock happen with no `await` in between, so concurrent cancels (or a payment) can't overlap.
  if (!tryLock(id)) throw new AppError('Another operation on this booking is in progress', 409);

  try {
    if (booking.status === 'paid') {
      const payment = findPaymentByBookingId(id);
      if (payment && payment.status === 'succeeded') {
        await issueRefund(payment, 'Booking cancelled by customer');
      }
    }
    // A refunded booking was already cancelled along with the refund.
    const current = bookingModel.findBookingById(id)!;
    const cancelled = current.status === 'cancelled' ? current : bookingModel.markBookingCancelled(id)!;
    notifications.bookingCancelled(cancelled);
    return cancelled;
  } finally {
    unlock(id);
  }
};

export type PaymentState = 'unpaid' | 'paid' | 'free' | 'refunded' | 'refund_pending';

/**
 * The status people are shown: confirmed (free), paid or cancelled. A priced booking that is still
 * awaiting payment is also "confirmed", with paymentStatus "unpaid".
 */
export const shownStatus = ({ status, totalPrice }: Booking): Booking['status'] =>
  status === 'paid' && totalPrice === 0 ? 'confirmed' : status;

/** A booking as its owner sees it: with the event, where the money is, and what can still be done. */
export const describeBooking = (booking: Booking) => {
  const event = findEventById(booking.eventId);
  const refund = findRefundByBookingId(booking.id);

  let paymentStatus: PaymentState = 'unpaid';
  if (refund) paymentStatus = 'refunded';
  else if (booking.status === 'paid' && booking.totalPrice === 0) paymentStatus = 'free';
  // Money was taken for an event that is off, and the automatic refund did not go through.
  else if (booking.status === 'paid') paymentStatus = event?.status === 'cancelled' ? 'refund_pending' : 'paid';

  return {
    ...booking,
    status: shownStatus(booking),
    event: event && {
      id: event.id,
      title: event.title,
      location: event.location,
      date: event.date,
      status: event.status,
      eventNumber: event.eventNumber,
    },
    paymentStatus,
    payBy:
      booking.status === 'confirmed' ? new Date(Date.parse(booking.createdAt) + holdMs()).toISOString() : undefined,
    refund: refund
      ? { id: refund.id, amount: refund.amount, reason: refund.reason, createdAt: refund.createdAt }
      : null,
    canCancel: booking.status !== 'cancelled' && !(event && hasStarted(event)) && !isCheckedIn(booking.id),
  };
};
