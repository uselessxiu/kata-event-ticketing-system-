import { listAllBookings } from '../models/booking.model';
import { findEventById, listAllEvents } from '../models/event.model';
import { listAllPayments } from '../models/payment.model';
import { listRefunds } from '../models/refund.model';
import { isCheckedIn } from '../models/ticket.model';
import { findUserById } from '../models/user.model';
import { shownStatus } from './bookings.service';

const sum = (values: number[]): number => Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;

/** Every event with its attendance and takings. Revenue excludes refunded payments. */
export const eventSummaries = () => {
  const bookings = listAllBookings();
  const payments = listAllPayments().filter((p) => p.status === 'succeeded');

  return listAllEvents().map((event) => {
    const active = bookings.filter((b) => b.eventId === event.id && b.status !== 'cancelled');
    const ids = new Set(active.map((b) => b.id));
    return {
      ...event,
      ticketsBooked: sum(active.map((b) => b.quantity)),
      ticketsPaid: sum(active.filter((b) => b.status === 'paid').map((b) => b.quantity)),
      revenue: sum(payments.filter((p) => ids.has(p.bookingId)).map((p) => p.amount)),
    };
  });
};

export const platformStats = () => {
  const events = eventSummaries();
  const count = (status: string) => events.filter((e) => e.status === status).length;

  return {
    events: { published: count('published'), draft: count('draft'), cancelled: count('cancelled') },
    ticketsBooked: sum(events.map((e) => e.ticketsBooked)),
    ticketsPaid: sum(events.map((e) => e.ticketsPaid)),
    revenue: sum(listAllPayments().filter((p) => p.status === 'succeeded').map((p) => p.amount)),
    refunded: sum(listRefunds().map((r) => r.amount)),
  };
};

/** Bookings with the customer and event names resolved, optionally for one event. */
export const bookingsWithDetails = (eventId?: string) =>
  listAllBookings()
    .filter((b) => eventId === undefined || b.eventId === eventId)
    .map((booking) => {
      const user = findUserById(booking.userId);
      return {
        ...booking,
        status: shownStatus(booking),
        userName: user?.name ?? 'Unknown',
        userEmail: user?.email ?? '',
        userAccountId: user?.accountId,
        eventTitle: findEventById(booking.eventId)?.title ?? 'Unknown event',
        checkedIn: isCheckedIn(booking.id) ? booking.quantity : 0,
      };
    });
