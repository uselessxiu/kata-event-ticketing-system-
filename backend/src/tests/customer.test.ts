import request from 'supertest';
import app from '../app';
import { resetBookings } from '../models/booking.model';
import { resetEvents, updateEvent } from '../models/event.model';
import { resetPayments } from '../models/payment.model';
import { resetRefunds } from '../models/refund.model';
import * as gateway from '../services/payment-gateway';
import { view } from './helpers/api';
import { bearer, tokenFor } from './helpers/tokens';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString();

const admin = tokenFor('admin');
const alice = tokenFor('customer', undefined, 'user-alice');

const createEvent = async (overrides: Record<string, unknown> = {}): Promise<string> => {
  const res = await request(app)
    .post('/api/events')
    .set('Authorization', bearer(admin))
    .send({ title: 'Rock Night', location: 'Berlin', category: 'concert', date: daysFromNow(30), price: 50, capacity: 10, ...overrides });
  return res.body.id;
};
/** The API refuses past dates, so tests move an event into the past directly. */
const startEvent = (eventId: string) => updateEvent(eventId, { date: daysFromNow(-1) });

const as = (token: string) => ({
  get: (path: string) => request(app).get(path).set('Authorization', bearer(token)),
  post: (path: string, body: object = {}) => request(app).post(path).set('Authorization', bearer(token)).send(body),
  patch: (path: string, body: object) => request(app).patch(path).set('Authorization', bearer(token)).send(body),
});
const book = async (eventId: string, quantity = 1): Promise<string> =>
  (await as(alice).post('/api/bookings', { eventId, quantity })).body.id;
const pay = (bookingId: string) =>
  as(alice).post('/api/payments', { bookingId, method: 'card', token: 'tok_visa' });

beforeEach(() => {
  resetEvents();
  resetBookings();
  resetPayments();
  resetRefunds();
});
afterEach(() => jest.restoreAllMocks());

describe('catalogue availability', () => {
  it('shows how many tickets remain in the list and on the event', async () => {
    const id = await createEvent({ capacity: 10 });
    await book(id, 3);

    expect((await view('/api/events')).body[0].ticketsRemaining).toBe(7);
    expect((await view(`/api/events/${id}`)).body.ticketsRemaining).toBe(7);
  });

  it('shows zero when sold out', async () => {
    const id = await createEvent({ capacity: 2 });
    await book(id, 2);
    expect((await view(`/api/events/${id}`)).body.ticketsRemaining).toBe(0);
  });
});

describe('booking details', () => {
  it('includes the event, payment status and whether it can be cancelled', async () => {
    const eventId = await createEvent();
    const id = await book(eventId, 2);

    const res = await as(alice).get(`/api/bookings/${id}`);

    expect(res.body).toMatchObject({
      id,
      event: { id: eventId, title: 'Rock Night', location: 'Berlin', status: 'published' },
      paymentStatus: 'unpaid',
      refund: null,
      canCancel: true,
    });
  });

  it('includes the same details in the list', async () => {
    const id = await book(await createEvent());
    await pay(id);

    const res = await as(alice).get('/api/bookings');
    expect(res.body[0]).toMatchObject({ event: { title: 'Rock Night' }, paymentStatus: 'paid', refund: null });
  });

  it('shows the refund after cancelling a paid booking', async () => {
    const id = await book(await createEvent(), 2);
    await pay(id);

    const cancelled = await as(alice).post(`/api/bookings/${id}/cancel`);

    expect(cancelled.body).toMatchObject({ paymentStatus: 'refunded', refund: { amount: 100 }, canCancel: false });
    const later = await as(alice).get(`/api/bookings/${id}`);
    expect(later.body).toMatchObject({ paymentStatus: 'refunded', refund: { amount: 100 } });
  });

  it('shows a refund as pending when the event was cancelled but the refund failed', async () => {
    const eventId = await createEvent();
    const id = await book(eventId);
    await pay(id);
    jest.spyOn(gateway, 'refund').mockResolvedValueOnce({ ok: false, reason: 'down' });
    await as(admin).patch(`/api/events/${eventId}`, { status: 'cancelled' });

    const res = await as(alice).get(`/api/bookings/${id}`);
    expect(res.body).toMatchObject({ paymentStatus: 'refund_pending', event: { status: 'cancelled' } });
  });
});

describe('events that have started', () => {
  it('cannot be booked', async () => {
    const eventId = await createEvent();
    startEvent(eventId);
    expect((await as(alice).post('/api/bookings', { eventId, quantity: 1 })).status).toBe(409);
  });

  it('cannot be paid for', async () => {
    const eventId = await createEvent();
    const id = await book(eventId);
    startEvent(eventId);
    expect((await pay(id)).status).toBe(409);
  });

  it('cannot be cancelled by the customer, so no refund is issued', async () => {
    const eventId = await createEvent();
    const id = await book(eventId);
    await pay(id);
    startEvent(eventId);

    expect((await as(alice).post(`/api/bookings/${id}/cancel`)).status).toBe(409);
    expect((await as(alice).get('/api/refunds')).body).toEqual([]);
    expect((await as(alice).get(`/api/bookings/${id}`)).body.canCancel).toBe(false);
  });
});

describe('account (/api/auth/me)', () => {
  let token: string;
  let counter = 0;
  let email: string;

  beforeEach(async () => {
    email = `dana${++counter}@example.test`;
    const res = await request(app).post('/api/auth/register').send({ name: 'Dana', email, password: 'Password123!' });
    token = res.body.token;
  });
  const login = (password: string) => request(app).post('/api/auth/login').send({ email, password });

  it('requires authentication', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).patch('/api/auth/me').send({ name: 'X' })).status).toBe(401);
  });

  it('returns the profile without the password hash', async () => {
    const res = await as(token).get('/api/auth/me');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: expect.any(String),
      name: 'Dana',
      email,
      role: 'customer',
      emailVerified: false,
      accountId: expect.any(Number),
    });
  });

  it('changes the name', async () => {
    const res = await as(token).patch('/api/auth/me', { name: ' Dana Lee ' });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Dana Lee');
  });

  it('changes the password', async () => {
    const res = await as(token).patch('/api/auth/me', { currentPassword: 'Password123!', newPassword: 'N3w-password!' });
    expect(res.status).toBe(200);
    expect((await login('N3w-password!')).status).toBe(200);
    expect((await login('Password123!')).status).toBe(401);
  });

  it('rejects a wrong current password with 400, so the session is not ended', async () => {
    const res = await as(token).patch('/api/auth/me', { currentPassword: 'wrong-one', newPassword: 'N3w-password!' });
    expect(res.status).toBe(400);
    expect((await login('Password123!')).status).toBe(200);
  });

  it.each([
    {},
    { name: '  ' },
    { newPassword: 'N3w-password!' },
    { currentPassword: 'Password123!', newPassword: 'short' },
  ])('returns 400 for %p', async (body) => {
    expect((await as(token).patch('/api/auth/me', body)).status).toBe(400);
  });

  it('ignores attempts to change role or email', async () => {
    const res = await as(token).patch('/api/auth/me', { name: 'Dana', role: 'admin', email: 'other@example.test' });
    expect(res.body).toMatchObject({ role: 'customer', email });
  });
});
