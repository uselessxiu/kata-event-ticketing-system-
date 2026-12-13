import { env } from '../config/env';
import { Booking, findBookingById, listAllBookings } from '../models/booking.model';
import { Event, findEventById, hasStarted } from '../models/event.model';
import { findRefundByBookingId } from '../models/refund.model';
import { findUserById } from '../models/user.model';
import * as mailer from './mailer';

/**
 * Emails about bookings. None of these are awaited: a slow or broken mail server must not slow or
 * fail the request. They go out one at a time, because an event can have many guests and mail
 * servers such as Gmail refuse a burst of connections.
 */
let queue: Promise<void> = Promise.resolve();

const send = (userId: string, subject: string, lines: (string | false)[]): void => {
  const user = findUserById(userId);
  if (!user) return;
  const text = [`Hi ${user.name},`, '', ...lines.filter((line) => line !== false)].join('\n');
  queue = queue
    .then(() => mailer.sendMail({ to: user.email, subject, text }))
    .catch((err: Error) => console.error(`Email not sent: ${err.message}`));
};

const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const when = (date: string) => `${dateFormat.format(new Date(date))} IST`;
const money = (amount: number) => (amount === 0 ? 'Free' : `₹${amount}`);
const bookingLink = (booking: Booking) => `${env.appUrl}/bookings/${booking.id}`;

const details = (event: Event, booking: Booking) => [
  `Event: ${event.title}`,
  `Date and time: ${when(event.date)}`,
  `Venue: ${event.location}`,
  `Seats: ${booking.quantity}`,
  `Total: ${money(booking.totalPrice)}`,
  `Booking ID: ${booking.id}`,
];

const refundLine = (booking: Booking) => {
  const refund = findRefundByBookingId(booking.id);
  return (
    !!refund && `₹${refund.amount} has been refunded to your original payment method. It can take a few days to show.`
  );
};

export const bookingConfirmed = (booking: Booking): void => {
  const event = findEventById(booking.eventId);
  if (!event) return;
  send(booking.userId, `Booking confirmed: ${event.title}`, [
    'Your booking is confirmed.',
    '',
    ...details(event, booking),
    '',
    `Your ticket: ${bookingLink(booking)}`,
  ]);
};

export const bookingCancelled = (booking: Booking): void => {
  const event = findEventById(booking.eventId);
  if (!event) return;
  send(booking.userId, `Booking cancelled: ${event.title}`, [
    'Your booking has been cancelled.',
    '',
    ...details(event, booking),
    refundLine(booking),
  ]);
};

/** `bookings` are the ones that were active when the event was called off. */
export const eventCancelled = (event: Event, bookings: Booking[]): void => {
  for (const { id } of bookings) {
    const booking = findBookingById(id)!;
    send(booking.userId, `Event cancelled: ${event.title}`, [
      'We are sorry: this event has been cancelled.',
      '',
      ...details(event, booking),
      refundLine(booking),
      // Still paid means the automatic refund did not go through.
      booking.status === 'paid' && booking.totalPrice > 0 && 'Your refund is still pending.',
    ]);
  }
};

/** Tells everyone with a paid booking about changes that affect their visit. */
export const eventChanged = (before: Event, after: Event): void => {
  if (hasStarted(after)) return;

  const changes = [
    before.title !== after.title && `Name: ${after.title} (was ${before.title})`,
    Date.parse(before.date) !== Date.parse(after.date) && `Date and time: ${when(after.date)} (was ${when(before.date)})`,
    before.location !== after.location && `Venue: ${after.location} (was ${before.location})`,
    (before.description ?? '') !== (after.description ?? '') &&
      `Description: ${after.description || '(removed)'}`,
  ].filter((line) => line !== false);
  if (changes.length === 0) return;

  const guests = new Map(
    listAllBookings()
      .filter((b) => b.eventId === after.id && b.status === 'paid')
      .map((b) => [b.userId, b]),
  );
  for (const booking of guests.values()) {
    send(booking.userId, `Event updated: ${after.title}`, [
      'An event you booked has changed.',
      '',
      ...changes,
      '',
      `Your booking: ${bookingLink(booking)}`,
    ]);
  }
};
