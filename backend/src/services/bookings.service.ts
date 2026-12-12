import { AppError } from '../errors/AppError';
import * as bookingModel from '../models/booking.model';
import { Booking } from '../models/booking.model';
import { findEventById } from '../models/event.model';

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
