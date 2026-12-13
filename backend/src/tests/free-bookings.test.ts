import request from 'supertest';
import app from '../app';
import { resetBookings } from '../models/booking.model';
import { resetEvents } from '../models/event.model';
import { resetPayments } from '../models/payment.model';
import { resetRefunds } from '../models/refund.model';
import { view } from './helpers/api';
import { bearer, tokenFor } from './helpers/tokens';

const daysFromNow = (days: number): string => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
const admin = tokenFor('admin');
const alice = tokenFor('customer', undefined, 'user-alice');

const as = (token: string) => ({
  get: (path: string) => request(app).get(path).set('Authorization', bearer(token)),
  post: (path: string, body: object = {}) => request(app).post(path).set('Authorization', bearer(token)).send(body),
  patch: (path: string, body: object) => request(app).patch(path).set('Authorization', bearer(token)).send(body),
});
const eventBody = (overrides: object = {}) => ({
  title: 'Open Mic',
  location: 'Pune',
  category: 'concert',
  date: daysFromNow(30),
  price: 0,
  capacity: 10,
  ...overrides,
});
const createEvent = async (overrides: object = {}): Promise<string> =>
  (await as(admin).post('/api/events', eventBody(overrides))).body.id;
const book = async (eventId: string, quantity = 1) =>
  (await as(alice).post('/api/bookings', { eventId, quantity })).body;

beforeEach(() => {
  resetEvents();
  resetBookings();
  resetPayments();
  resetRefunds();
});

describe('free bookings', () => {
  it('are confirmed straight away, with nothing to pay', async () => {
    const booking = await book(await createEvent(), 2);
    expect(booking).toMatchObject({ totalPrice: 0, status: 'confirmed' });

    const details = await as(alice).get(`/api/bookings/${booking.id}`);
    expect(details.body).toMatchObject({ paymentStatus: 'free', canCancel: true });
  });

  it('cannot be paid for', async () => {
    const { id } = await book(await createEvent());
    const res = await as(alice).post('/api/payments', { bookingId: id, method: 'card', token: 'tok_visa' });
    expect(res.status).toBe(409);
  });

  it('can be cancelled, which frees the seats without a refund', async () => {
    const eventId = await createEvent();
    const { id } = await book(eventId, 3);

    const res = await as(alice).post(`/api/bookings/${id}/cancel`);

    expect(res.body).toMatchObject({ status: 'cancelled', paymentStatus: 'unpaid', refund: null });
    expect((await view(`/api/events/${eventId}`)).body.ticketsRemaining).toBe(10);
  });

  it('are cancelled with their event', async () => {
    const eventId = await createEvent();
    await book(eventId);

    const res = await as(admin).patch(`/api/events/${eventId}`, { status: 'cancelled' });

    expect(res.body.cancellation).toEqual({ cancelled: 1, refunded: 0, failed: 0 });
  });
});

describe('ticket price', () => {
  it.each([0.5, 0.99])('rejects %p, which no payment provider can charge', async (price) => {
    expect((await as(admin).post('/api/events', eventBody({ price }))).status).toBe(400);
    const eventId = await createEvent({ price: 100 });
    expect((await as(admin).patch(`/api/events/${eventId}`, { price })).status).toBe(400);
  });

  it.each([0, 1])('accepts %p', async (price) => {
    expect((await as(admin).post('/api/events', eventBody({ price }))).status).toBe(201);
  });
});
