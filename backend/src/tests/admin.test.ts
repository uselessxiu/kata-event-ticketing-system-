import request from 'supertest';
import app from '../app';
import { resetBookings } from '../models/booking.model';
import { resetEvents } from '../models/event.model';
import { findUserByEmail, updateUser } from '../models/user.model';
import { resetPayments } from '../models/payment.model';
import { resetRefunds } from '../models/refund.model';
import { seedAdmin } from '../services/auth.service';
import * as gateway from '../services/payment-gateway';
import { bearer, tokenFor } from './helpers/tokens';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString();

const admin = tokenFor('admin');
const alice = tokenFor('customer', undefined, 'user-alice');
const NON_EXISTENT_ID = '123e4567-e89b-42d3-a456-426614174000';

const eventBody = (overrides: Record<string, unknown> = {}) => ({
  title: 'Rock Night', location: 'Berlin', date: daysFromNow(30), price: 50, capacity: 10, ...overrides,
});
const api = {
  create: (body = eventBody()) => request(app).post('/api/events').set('Authorization', bearer(admin)).send(body),
  patch: (id: string, body: Record<string, unknown>, token = admin) =>
    request(app).patch(`/api/events/${id}`).set('Authorization', bearer(token)).send(body),
  book: (eventId: string, quantity = 1, token = alice) =>
    request(app).post('/api/bookings').set('Authorization', bearer(token)).send({ eventId, quantity }),
  pay: (bookingId: string) =>
    request(app).post('/api/payments').set('Authorization', bearer(alice)).send({ bookingId, method: 'card', token: 'tok_visa' }),
  get: (path: string, token = admin) => request(app).get(path).set('Authorization', bearer(token)),
};

beforeEach(() => {
  resetEvents();
  resetBookings();
  resetPayments();
  resetRefunds();
});
afterEach(() => jest.restoreAllMocks());

describe('admin account seeding', () => {
  const login = (email: string, password: string) => request(app).post('/api/auth/login').send({ email, password });

  it('creates an admin who can log in', async () => {
    await seedAdmin('Boss@Example.test', 'test-admin-password');
    const res = await login('boss@example.test', 'test-admin-password');
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('admin');
  });

  it('does nothing when not configured', async () => {
    await expect(seedAdmin(undefined, undefined)).resolves.toBeUndefined();
  });

  it('refuses a short password', async () => {
    await expect(seedAdmin('weak@example.test', 'short')).rejects.toThrow(/at least 8/);
  });

  it('does not overwrite an existing account', async () => {
    await seedAdmin('once@example.test', 'first-password');
    await seedAdmin('once@example.test', 'second-password');
    expect((await login('once@example.test', 'first-password')).status).toBe(200);
  });
});

describe('event status', () => {
  it('publishes by default', async () => {
    expect((await api.create()).body.status).toBe('published');
  });

  it('hides drafts from the public list and lookup', async () => {
    const { body } = await api.create(eventBody({ status: 'draft' }));
    expect((await request(app).get('/api/events')).body).toEqual([]);
    expect((await request(app).get(`/api/events/${body.id}`)).status).toBe(404);
    expect((await api.book(body.id)).status).toBe(404);
  });

  it('rejects an unknown status on create', async () => {
    expect((await api.create(eventBody({ status: 'cancelled' }))).status).toBe(400);
  });
});

describe('PATCH /api/events/:id', () => {
  it('requires an admin', async () => {
    const { body } = await api.create();
    expect((await request(app).patch(`/api/events/${body.id}`).send({ price: 1 })).status).toBe(401);
    expect((await api.patch(body.id, { price: 1 }, alice)).status).toBe(403);
  });

  it('changes the price without altering existing bookings', async () => {
    const { body } = await api.create();
    const booking = await api.book(body.id, 2);

    const res = await api.patch(body.id, { price: 80 });
    expect(res.status).toBe(200);
    expect(res.body.price).toBe(80);
    expect((await api.get(`/api/bookings/${booking.body.id}`, alice)).body.totalPrice).toBe(100);
  });

  it.each([{ price: -1 }, { capacity: 0 }, { title: ' ' }, { date: daysFromNow(-1) }, { status: 'sold' }, {}])(
    'returns 400 for %p',
    async (change) => {
      const { body } = await api.create();
      expect((await api.patch(body.id, change)).status).toBe(400);
    },
  );

  it('returns 404 for a missing event and 400 for a malformed id', async () => {
    expect((await api.patch(NON_EXISTENT_ID, { price: 1 })).status).toBe(404);
    expect((await api.patch('nope', { price: 1 })).status).toBe(400);
  });

  it('will not lower capacity below the tickets already booked', async () => {
    const { body } = await api.create();
    await api.book(body.id, 4);
    expect((await api.patch(body.id, { capacity: 3 })).status).toBe(409);
    expect((await api.patch(body.id, { capacity: 4 })).status).toBe(200);
  });

  it('will not unpublish an event that has bookings', async () => {
    const { body } = await api.create();
    await api.book(body.id);
    expect((await api.patch(body.id, { status: 'draft' })).status).toBe(409);
  });

  it('publishes a draft', async () => {
    const { body } = await api.create(eventBody({ status: 'draft' }));

    const res = await api.patch(body.id, { status: 'published' });

    expect(res.status).toBe(200);
    expect((await request(app).get('/api/events')).body).toHaveLength(1);
    expect((await api.book(body.id)).status).toBe(201);
  });

  it('unpublishes an event that has no bookings', async () => {
    const { body } = await api.create();

    const res = await api.patch(body.id, { status: 'draft' });

    expect(res.status).toBe(200);
    expect((await request(app).get('/api/events')).body).toEqual([]);
  });

  it('counts a booking being paid during cancellation as failed, so it can be refunded afterwards', async () => {
    const { body } = await api.create();
    const booking = await api.book(body.id);

    // Hold the gateway charge open so the cancellation arrives while the payment is in progress.
    let release!: (result: gateway.ChargeResult) => void;
    let started!: () => void;
    const charging = new Promise<void>((resolve) => (started = resolve));
    jest.spyOn(gateway, 'charge').mockImplementationOnce(() => {
      started();
      return new Promise((resolve) => (release = resolve));
    });
    const paying = api.pay(booking.body.id).then((res) => res);
    await charging;

    const cancel = await api.patch(body.id, { status: 'cancelled' });
    release({ ok: true, reference: 'ch_test' });

    expect(cancel.body.cancellation).toMatchObject({ cancelled: 0, refunded: 0, failed: 1 });
    expect((await paying).status).toBe(201);
    const refund = await request(app)
      .post('/api/refunds')
      .set('Authorization', bearer(admin))
      .send({ bookingId: booking.body.id });
    expect(refund.status).toBe(201);
  });

  it('cancelling an event cancels its bookings and refunds paid ones', async () => {
    const { body } = await api.create();
    const paid = await api.book(body.id, 2);
    const unpaid = await api.book(body.id, 1);
    await api.pay(paid.body.id);

    const res = await api.patch(body.id, { status: 'cancelled' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'cancelled', cancellation: { cancelled: 2, refunded: 1, failed: 0 } });
    expect((await api.get(`/api/bookings/${unpaid.body.id}`, alice)).body.status).toBe('cancelled');
    expect((await api.get('/api/refunds', alice)).body).toHaveLength(1);
    expect((await api.book(body.id)).status).toBe(409);
    expect((await request(app).get('/api/events')).body).toEqual([]);
  });

  it('reports bookings whose refund failed and leaves them paid', async () => {
    const { body } = await api.create();
    const booking = await api.book(body.id);
    await api.pay(booking.body.id);
    jest.spyOn(gateway, 'refund').mockResolvedValueOnce({ ok: false, reason: 'down' });

    const res = await api.patch(body.id, { status: 'cancelled' });

    expect(res.body.cancellation).toMatchObject({ failed: 1, refunded: 0 });
    expect((await api.get(`/api/bookings/${booking.body.id}`, alice)).body.status).toBe('paid');
  });

  it('cannot change a cancelled event', async () => {
    const { body } = await api.create();
    await api.patch(body.id, { status: 'cancelled' });
    expect((await api.patch(body.id, { status: 'published' })).status).toBe(409);
  });
});

describe('admin reads', () => {
  it.each(['/api/admin/stats', '/api/admin/events', '/api/admin/bookings'])('%s is admin only', async (path) => {
    expect((await request(app).get(path)).status).toBe(401);
    expect((await api.get(path, alice)).status).toBe(403);
  });

  it('summarises attendance and money per event and overall', async () => {
    const { body } = await api.create();
    await api.create(eventBody({ title: 'Draft', status: 'draft' }));
    const paid = await api.book(body.id, 2);
    await api.book(body.id, 3);
    await api.pay(paid.body.id);

    const events = (await api.get('/api/admin/events')).body;
    expect(events).toHaveLength(2);
    expect(events.find((e: { id: string }) => e.id === body.id)).toMatchObject({
      ticketsBooked: 5, ticketsPaid: 2, revenue: 100,
    });
    expect((await api.get('/api/admin/stats')).body).toMatchObject({
      events: { published: 1, draft: 1, cancelled: 0 }, ticketsBooked: 5, ticketsPaid: 2, revenue: 100, refunded: 0,
    });
  });

  it('lists bookings with who booked and for what, filterable by event', async () => {
    const register = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Cara', email: 'cara@example.test', password: 'Password123!' });
    // Booking needs a confirmed address.
    updateUser({ ...findUserByEmail('cara@example.test')!, emailVerified: true });
    const first = await api.create();
    const second = await api.create(eventBody({ title: 'Other' }));
    await api.book(first.body.id, 1, register.body.token);
    await api.book(second.body.id, 1);

    const res = await api.get(`/api/admin/bookings?eventId=${first.body.id}`);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ userName: 'Cara', userEmail: 'cara@example.test', eventTitle: 'Rock Night' });
    expect((await api.get('/api/admin/bookings')).body).toHaveLength(2);
  });
});
