import { AppError } from '../errors/AppError';
import { findBookingById } from '../models/booking.model';
import { findEventById } from '../models/event.model';
import * as ticketModel from '../models/ticket.model';
import { Ticket } from '../models/ticket.model';
import { findUserById } from '../models/user.model';
import { ticketCode } from '../utils/random';
import { getUserBooking } from './bookings.service';

/**
 * The booking's one ticket, which admits all of its seats. Issued the first time it is asked for,
 * which also covers older bookings. Returned as a list, so an unpaid booking's answer stays a 409.
 */
export const listTicketsFor = (bookingId: string, userId: string): (Ticket & { seats: number })[] => {
  const booking = getUserBooking(bookingId, userId);
  if (booking.status !== 'paid') {
    throw new AppError('Tickets are available once the booking is paid and not cancelled', 409);
  }

  if (!ticketModel.findTicketByBooking(booking.id)) {
    ticketModel.createTicket({ code: ticketCode(), bookingId: booking.id });
  }
  return [{ ...ticketModel.findTicketByBooking(booking.id)!, seats: booking.quantity }];
};

interface Door {
  /** The event at this door, if only that one should be let in. */
  eventId?: string;
  /** Set when an organizer is checking in: only their own events exist for them. */
  organizerId?: string;
}

/** Admits everyone on one booking. */
export const checkIn = (input: string, { eventId, organizerId }: Door = {}) => {
  const code = input.trim().toUpperCase();
  const ticket = ticketModel.findTicket(code);
  const booking = ticket && findBookingById(ticket.bookingId);
  const event = booking && findEventById(booking.eventId);
  if (!ticket || !booking || (organizerId && event?.createdBy !== organizerId)) {
    throw new AppError('No ticket has this ID', 404);
  }

  if (eventId && booking.eventId !== eventId) throw new AppError(`This ticket is for ${event?.title ?? 'another event'}`, 409);
  if (event?.status === 'cancelled') throw new AppError('This event has been cancelled', 409);
  if (booking.status !== 'paid') throw new AppError('This booking was cancelled or refunded', 409);
  if (ticket.checkedInAt) {
    // Said as "how long ago", which is right in every time zone.
    const minutes = Math.floor((Date.now() - Date.parse(ticket.checkedInAt)) / 60_000);
    const ago = minutes < 1 ? 'less than a minute' : `${minutes} minute${minutes === 1 ? '' : 's'}`;
    throw new AppError(`Already checked in ${ago} ago`, 409);
  }

  const checkedInAt = new Date().toISOString();
  ticketModel.markCheckedIn(code, checkedInAt);
  return {
    code,
    checkedInAt,
    seats: booking.quantity,
    name: findUserById(booking.userId)?.name ?? 'Unknown',
    eventTitle: event?.title ?? 'Unknown event',
    eventNumber: event?.eventNumber,
  };
};
