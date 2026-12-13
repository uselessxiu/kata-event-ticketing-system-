import { AppError } from '../errors/AppError';
import { findBookingById } from '../models/booking.model';
import { findEventById } from '../models/event.model';
import * as ticketModel from '../models/ticket.model';
import { Ticket } from '../models/ticket.model';
import { findUserById } from '../models/user.model';
import { ticketCode } from '../utils/random';
import { getUserBooking } from './bookings.service';

/** One ticket per seat. Issued the first time they are asked for, which also covers older bookings. */
export const listTicketsFor = (bookingId: string, userId: string): Ticket[] => {
  const booking = getUserBooking(bookingId, userId);
  if (booking.status !== 'paid') {
    throw new AppError('Tickets are available once the booking is paid and not cancelled', 409);
  }

  const existing = ticketModel.listTickets(booking.id);
  if (existing.length > 0) return existing;

  ticketModel.createTickets(
    Array.from({ length: booking.quantity }, (_, i) => ({ code: ticketCode(), bookingId: booking.id, seat: i + 1 })),
  );
  return ticketModel.listTickets(booking.id);
};

/** Admits one person. `eventId`, if given, is the event at this door. */
export const checkIn = (input: string, eventId?: string) => {
  const code = input.trim().toUpperCase();
  const ticket = ticketModel.findTicket(code);
  if (!ticket) throw new AppError('No ticket has this ID', 404);

  const booking = findBookingById(ticket.bookingId)!;
  const event = findEventById(booking.eventId);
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
    seat: ticket.seat,
    quantity: booking.quantity,
    name: findUserById(booking.userId)?.name ?? 'Unknown',
    eventTitle: event?.title ?? 'Unknown event',
  };
};
