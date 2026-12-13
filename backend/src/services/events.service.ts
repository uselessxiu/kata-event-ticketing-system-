import { AppError } from '../errors/AppError';
import * as bookingModel from '../models/booking.model';
import * as eventModel from '../models/event.model';
import { findPaymentByBookingId } from '../models/payment.model';
import type { TokenUser } from '../utils/token';
import { tryLock, unlock } from './booking-lock';
import * as notifications from './notifications.service';
import { issueRefund } from './refunds.service';

export interface CancellationSummary {
  cancelled: number;
  refunded: number;
  /** Bookings left untouched because the refund failed or a payment was in progress. */
  failed: number;
}

/** Cancels every active booking of a cancelled event, refunding the paid ones. */
const cancelEventBookings = async (event: eventModel.Event): Promise<CancellationSummary> => {
  const summary: CancellationSummary = { cancelled: 0, refunded: 0, failed: 0 };
  const active = bookingModel.listAllBookings().filter((b) => b.eventId === event.id && b.status !== 'cancelled');

  for (const { id } of active) {
    if (!tryLock(id)) {
      summary.failed += 1;
      continue;
    }
    try {
      // Re-read: the booking may have changed while earlier refunds were in flight.
      const booking = bookingModel.findBookingById(id);
      if (!booking || booking.status === 'cancelled') continue;

      const payment = booking.status === 'paid' ? findPaymentByBookingId(id) : undefined;
      if (payment?.status === 'succeeded') {
        await issueRefund(payment, 'Event cancelled');
        summary.refunded += 1; // refunding also cancels the booking
      } else {
        bookingModel.markBookingCancelled(id);
      }
      summary.cancelled += 1;
    } catch (err) {
      console.error(`Could not cancel booking ${id}`, err);
      summary.failed += 1;
    } finally {
      unlock(id);
    }
  }
  notifications.eventCancelled(event, active);
  return summary;
};

/**
 * The event, if this person may manage it: admins any event, organizers their own. Someone else's
 * is reported as missing, so organizers can't discover each other's drafts.
 */
export const findManagedEvent = (id: string, user: TokenUser): eventModel.Event => {
  const event = eventModel.findEventById(id);
  if (!event || (user.role !== 'admin' && event.createdBy !== user.id)) throw new AppError('Event not found', 404);
  return event;
};

/** Removes an event nobody has ever booked. Otherwise the bookings and payments need it to stay. */
export const deleteEvent = (id: string, user: TokenUser): void => {
  findManagedEvent(id, user);
  if (bookingModel.listAllBookings().some((b) => b.eventId === id)) {
    throw new AppError('This event has bookings, so it cannot be deleted. Cancel it instead.', 409);
  }
  eventModel.deleteEvent(id);
};

const assertCodeFree = (code: string, eventId?: string): void => {
  const holder = eventModel.findEventByCode(code);
  if (holder && holder.id !== eventId) throw new AppError(`Event code ${code} is already used by another event`, 409);
};

export const createEvent = (input: eventModel.NewEvent): eventModel.Event => {
  if (input.code) assertCodeFree(input.code);
  return eventModel.createEvent(input);
};

export const addSeats = (id: string, seats: number, user: TokenUser): eventModel.Event => {
  const event = findManagedEvent(id, user);
  if (event.status === 'cancelled') throw new AppError('A cancelled event cannot be changed', 409);
  if (!Number.isSafeInteger(event.capacity + seats)) throw new AppError('That is too many seats', 400);
  return eventModel.updateEvent(id, { capacity: event.capacity + seats })!;
};

export const updateEvent = async (id: string, changes: Partial<eventModel.NewEvent>, user: TokenUser) => {
  const event = findManagedEvent(id, user);
  if (event.status === 'cancelled') throw new AppError('A cancelled event cannot be changed', 409);
  if (changes.code !== undefined) assertCodeFree(changes.code, id);

  const booked = bookingModel.countBookedTickets(id);
  if (changes.capacity !== undefined && changes.capacity < booked) {
    throw new AppError(`Capacity cannot be lower than the ${booked} tickets already booked`, 409);
  }
  if (changes.status === 'draft' && booked > 0) {
    throw new AppError('This event has bookings, so it cannot be unpublished. Cancel it instead.', 409);
  }

  // Applied before any refund so that no new bookings can arrive while refunds are running.
  const updated = eventModel.updateEvent(id, changes)!;
  if (changes.status !== 'cancelled') {
    notifications.eventChanged(event, updated);
    return updated;
  }

  return { ...updated, cancellation: await cancelEventBookings(updated) };
};
