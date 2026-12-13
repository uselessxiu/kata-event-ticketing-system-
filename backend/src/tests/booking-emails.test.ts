import { updateEvent } from '../models/event.model';
import { findUserById, updateUser } from '../models/user.model';
import type { Mail } from '../services/mailer';
import { anonymous, as, captureMail, createEvent } from './helpers/api';
import { tokenFor } from './helpers/tokens';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString();
const admin = tokenFor('admin');
let count = 0;
let sent: Mail[];
let alice: { email: string; token: string };

const signUp = async () => {
  const email = `buyer-${(count += 1)}@example.com`;
  const res = await anonymous('/api/auth/register', { name: 'Asha', email, password: 'correct-horse' });
  updateUser({ ...findUserById(res.body.user.id)!, emailVerified: true });
  return { email, token: res.body.token as string };
};

/** Emails are sent after the response, so give them a turn. */
const emails = async (): Promise<Mail[]> => {
  await new Promise(setImmediate);
  return sent;
};
const book = async (eventId: string, quantity = 1, token = alice.token) =>
  (await as(token).post('/api/bookings', { eventId, quantity })).body as { id: string };
const pay = (bookingId: string, token = 'tok_visa') =>
  as(alice.token).post('/api/payments', { bookingId, method: 'card', token });
const cancel = (bookingId: string) => as(alice.token).post(`/api/bookings/${bookingId}/cancel`);
const change = (eventId: string, changes: object) => as(admin).patch(`/api/events/${eventId}`, changes);
/** Forgets the sign-up codes and whatever else went out while setting up. */
const forget = async () => void (await emails()).splice(0);

beforeEach(async () => {
  sent = captureMail();
  alice = await signUp();
  await forget();
});
afterEach(() => jest.restoreAllMocks());

describe('booking confirmation', () => {
  it('is sent for a free booking, with the details', async () => {
    const eventId = await createEvent({ price: 0, title: 'Open Mic', location: 'Kolkata', category: 'concert', date: '2030-12-24T12:30:00.000Z' });
    const booking = await book(eventId, 2);

    const [mail, ...rest] = await emails();
    expect(rest).toHaveLength(0);
    expect(mail.to).toBe(alice.email);
    expect(mail.subject).toBe('Booking confirmed: Open Mic');
    for (const detail of ['Asha', 'Open Mic', 'Kolkata', '24 December 2030', '6:00 pm IST', 'Seats: 2', 'Free']) {
      expect(mail.text).toContain(detail);
    }
    expect(mail.text).toContain(`http://app.test/bookings/${booking.id}`);
  });

  it('is sent for a priced booking only once it has been paid', async () => {
    const booking = await book(await createEvent({ price: 250 }), 2);
    expect(await emails()).toHaveLength(0);

    await pay(booking.id, 'tok_declined');
    expect(await emails()).toHaveLength(0);

    await pay(booking.id);
    expect((await emails()).map((m) => m.subject)).toEqual(['Booking confirmed: Rock Night']);
    expect(sent[0].text).toContain('₹500');
  });
});

describe('cancellation confirmation', () => {
  it('is sent when the user cancels, and says what was refunded', async () => {
    const booking = await book(await createEvent({ price: 250 }), 2);
    await pay(booking.id);
    await forget();

    await cancel(booking.id);

    const [mail, ...rest] = await emails();
    expect(rest).toHaveLength(0);
    expect(mail).toMatchObject({ to: alice.email, subject: 'Booking cancelled: Rock Night' });
    expect(mail.text).toContain('₹500 has been refunded');
  });

  it('mentions no refund for a booking that was never paid', async () => {
    const booking = await book(await createEvent());
    await cancel(booking.id);

    expect((await emails()).map((m) => m.subject)).toEqual(['Booking cancelled: Rock Night']);
    expect(sent[0].text).not.toMatch(/refund/i);
  });

  it('is sent once, not again for a repeated request', async () => {
    const booking = await book(await createEvent());
    await cancel(booking.id);
    await cancel(booking.id);
    expect(await emails()).toHaveLength(1);
  });

  it('is sent when an admin refunds the booking', async () => {
    const booking = await book(await createEvent({ price: 250 }));
    await pay(booking.id);
    await forget();

    await as(admin).post('/api/refunds', { bookingId: booking.id });

    expect((await emails()).map((m) => [m.to, m.subject])).toEqual([[alice.email, 'Booking cancelled: Rock Night']]);
  });
});

describe('changes to an event', () => {
  let eventId: string;

  beforeEach(async () => {
    eventId = await createEvent({ price: 0, location: 'Pune' });
    await book(eventId);
    await forget();
  });

  it('are emailed to people who booked, showing old and new', async () => {
    await change(eventId, { location: 'Mumbai', title: 'Rock Morning' });

    const [mail, ...rest] = await emails();
    expect(rest).toHaveLength(0);
    expect(mail).toMatchObject({ to: alice.email, subject: 'Event updated: Rock Morning' });
    expect(mail.text).toContain('Venue: Mumbai (was Pune)');
    expect(mail.text).toContain('Name: Rock Morning (was Rock Night)');
    expect(mail.text).not.toContain('Date and time: ');
  });

  it('include a new date', async () => {
    await change(eventId, { date: '2031-01-05T04:30:00.000Z' });
    expect((await emails())[0].text).toMatch(/Date and time: .*5 January 2031.*10:00 am IST \(was /);
  });

  it('send one email per person, however many bookings they have', async () => {
    const bob = await signUp();
    await book(eventId);
    await book(eventId, 1, bob.token);
    await forget();

    await change(eventId, { location: 'Mumbai' });

    expect((await emails()).map((m) => m.to).sort()).toEqual([alice.email, bob.email].sort());
  });

  it('are not emailed when nothing a guest would care about changed', async () => {
    await change(eventId, { location: 'Pune', capacity: 80, price: 100, category: 'music' });
    expect(await emails()).toHaveLength(0);
  });

  it('are not emailed to someone who cancelled', async () => {
    const bob = await signUp();
    const booking = await book(eventId, 1, bob.token);
    await as(bob.token).post(`/api/bookings/${booking.id}/cancel`);
    await forget();

    await change(eventId, { location: 'Mumbai' });

    expect((await emails()).map((m) => m.to)).toEqual([alice.email]);
  });

  it('are not emailed once the event is over', async () => {
    updateEvent(eventId, { date: daysFromNow(-2) }); // the API does not accept a past date
    await change(eventId, { location: 'Mumbai' });
    expect(await emails()).toHaveLength(0);
  });
});

describe('a cancelled event', () => {
  it('is emailed to everyone who booked, with their refund', async () => {
    const eventId = await createEvent({ price: 250 });
    const booking = await book(eventId, 2);
    await pay(booking.id);
    await forget();

    await change(eventId, { status: 'cancelled' });

    const [mail, ...rest] = await emails();
    expect(rest).toHaveLength(0);
    expect(mail).toMatchObject({ to: alice.email, subject: 'Event cancelled: Rock Night' });
    expect(mail.text).toContain('₹500 has been refunded');
  });
});

describe('a broken mail server', () => {
  it('does not stop a booking', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const eventId = await createEvent({ price: 0 });
    const mailer = await import('../services/mailer');
    jest.spyOn(mailer, 'sendMail').mockRejectedValue(new Error('down'));

    expect((await as(alice.token).post('/api/bookings', { eventId, quantity: 1 })).status).toBe(201);
    await new Promise(setImmediate);
    expect(console.error).toHaveBeenCalledWith('Email not sent: down');
  });
});
