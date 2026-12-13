import request from 'supertest';
import app from '../app';
import { resetBookings } from '../models/booking.model';
import { resetEvents } from '../models/event.model';
import { resetPayments } from '../models/payment.model';
import { resetRefunds } from '../models/refund.model';
import * as gateway from '../services/payment-gateway';
import { bearer, tokenFor } from './helpers/tokens';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString();

const adminToken = tokenFor('admin', undefined, 'user-admin');
const otherAdminToken = tokenFor('admin', undefined, 'user-admin-2');
const aliceToken = tokenFor('customer', undefined, 'user-alice');
const bobToken = tokenFor('customer', undefined, 'user-bob');

const NON_EXISTENT_ID = '123e4567-e89b-42d3-a456-426614174000';

const createEvent = async (overrides: Record<string, unknown> = {}): Promise<string> => {
  const res = await request(app)
    .post('/api/events')
    .set('Authorization', bearer(adminToken))
    .send({ title: 'Rock Night', location: 'Berlin', category: 'concert', date: daysFromNow(30), price: 50, capacity: 10, ...overrides });
  if (res.status !== 201) throw new Error(`Test setup failed: event (${res.status})`);
  return res.body.id;
};

const book = async (userToken: string, eventId: string, quantity = 1): Promise<string> => {
  const res = await request(app)
    .post('/api/bookings')
    .set('Authorization', bearer(userToken))
    .send({ eventId, quantity });
  if (res.status !== 201) throw new Error(`Test setup failed: booking (${res.status})`);
  return res.body.id;
};

const payFor = async (userToken: string, bookingId: string): Promise<string> => {
  const res = await request(app)
    .post('/api/payments')
    .set('Authorization', bearer(userToken))
    .send({ bookingId, method: 'card', token: 'tok_visa' });
  if (res.status !== 201) throw new Error(`Test setup failed: payment (${res.status})`);
  return res.body.id;
};

/** Creates a paid booking for a user and returns the ids. */
const paidBooking = async (userToken = aliceToken, { price = 50, quantity = 2, capacity = 10 } = {}) => {
  const eventId = await createEvent({ price, capacity });
  const bookingId = await book(userToken, eventId, quantity);
  const paymentId = await payFor(userToken, bookingId);
  return { eventId, bookingId, paymentId };
};

const refund = (token: string, body: Record<string, unknown>) =>
  request(app).post('/api/refunds').set('Authorization', bearer(token)).send(body);

const cancelBooking = (token: string, id: string) =>
  request(app).post(`/api/bookings/${id}/cancel`).set('Authorization', bearer(token));
const getBooking = (token: string, id: string) =>
  request(app).get(`/api/bookings/${id}`).set('Authorization', bearer(token));
const getPayment = (token: string, id: string) =>
  request(app).get(`/api/payments/${id}`).set('Authorization', bearer(token));
const listRefunds = (token: string) => request(app).get('/api/refunds').set('Authorization', bearer(token));

beforeEach(() => {
  resetEvents();
  resetBookings();
  resetPayments();
  resetRefunds();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('POST /api/refunds', () => {
  describe('authentication and authorization', () => {
    it('returns 401 when no token is provided', async () => {
      const { bookingId } = await paidBooking();
      const res = await request(app).post('/api/refunds').send({ bookingId });
      expect(res.status).toBe(401);
    });

    it('returns 401 for an invalid token', async () => {
      const { bookingId } = await paidBooking();
      const res = await request(app).post('/api/refunds').set('Authorization', 'Bearer garbage').send({ bookingId });
      expect(res.status).toBe(401);
    });

    it('returns 403 when a customer tries to issue a refund, even for their own booking', async () => {
      const { bookingId, paymentId } = await paidBooking(aliceToken);

      const res = await refund(aliceToken, { bookingId });
      expect(res.status).toBe(403);

      // Nothing changed.
      expect((await getPayment(aliceToken, paymentId)).body.status).toBe('succeeded');
      expect((await getBooking(aliceToken, bookingId)).body.status).toBe('paid');
    });

    it('returns 403 for an organizer', async () => {
      const { bookingId } = await paidBooking();
      expect((await refund(tokenFor('organizer'), { bookingId })).status).toBe(403);
    });

    it('checks authorization before validating the body', async () => {
      expect((await refund(aliceToken, {})).status).toBe(403);
    });
  });

  describe('valid refund', () => {
    it('refunds the full payment amount and returns the refund', async () => {
      const { bookingId, paymentId } = await paidBooking(aliceToken, { price: 50, quantity: 2 });

      const res = await refund(adminToken, { bookingId, reason: 'Event moved' });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        bookingId,
        paymentId,
        userId: 'user-alice',
        amount: 100,
        currency: 'INR',
        reason: 'Event moved',
        status: 'succeeded',
      });
      expect(typeof res.body.id).toBe('string');
    });

    it('does not require a reason', async () => {
      const { bookingId } = await paidBooking();
      const res = await refund(adminToken, { bookingId });
      expect(res.status).toBe(201);
    });

    it('marks the payment as refunded', async () => {
      const { bookingId, paymentId } = await paidBooking();
      await refund(adminToken, { bookingId });

      expect((await getPayment(aliceToken, paymentId)).body.status).toBe('refunded');
    });

    it('cancels the booking, so a refunded ticket is no longer valid', async () => {
      const { bookingId } = await paidBooking();
      await refund(adminToken, { bookingId });

      expect((await getBooking(aliceToken, bookingId)).body.status).toBe('cancelled');
    });

    it('frees the seats for other customers', async () => {
      const { eventId, bookingId } = await paidBooking(aliceToken, { quantity: 2, capacity: 2 });
      const full = await request(app)
        .post('/api/bookings')
        .set('Authorization', bearer(bobToken))
        .send({ eventId, quantity: 1 });
      expect(full.status).toBe(409);

      expect((await refund(adminToken, { bookingId })).status).toBe(201);

      const again = await request(app)
        .post('/api/bookings')
        .set('Authorization', bearer(bobToken))
        .send({ eventId, quantity: 2 });
      expect(again.status).toBe(201);
    });

    it('records the refund so the customer can see it', async () => {
      const { bookingId } = await paidBooking();
      const created = await refund(adminToken, { bookingId });
      expect(created.status).toBe(201);

      const mine = await listRefunds(aliceToken);
      expect(mine.body).toHaveLength(1);
      expect(mine.body[0].id).toBe(created.body.id);
    });
  });

  describe('validation', () => {
    it('returns 400 when bookingId is missing', async () => {
      expect((await refund(adminToken, { reason: 'oops' })).status).toBe(400);
    });

    it.each(['abc', '12345', 123, null])('returns 400 for malformed bookingId %p', async (bookingId) => {
      expect((await refund(adminToken, { bookingId })).status).toBe(400);
    });

    it.each([42, true, {}, ['x']])('returns 400 for a non-string reason %p', async (reason) => {
      const { bookingId } = await paidBooking();
      expect((await refund(adminToken, { bookingId, reason })).status).toBe(400);
    });

    it('returns 400 for an over-long reason', async () => {
      const { bookingId } = await paidBooking();
      expect((await refund(adminToken, { bookingId, reason: 'x'.repeat(501) })).status).toBe(400);
    });

    it('validates the body before looking up the booking', async () => {
      // A bad reason on a non-existent booking is a 400, not a 404.
      expect((await refund(adminToken, { bookingId: NON_EXISTENT_ID, reason: 42 })).status).toBe(400);
    });

    it('ignores an amount sent by the client and refunds the full payment', async () => {
      const { bookingId } = await paidBooking(aliceToken, { price: 50, quantity: 2 });
      const res = await refund(adminToken, { bookingId, amount: 1 });

      expect(res.status).toBe(201);
      expect(res.body.amount).toBe(100);
    });
  });

  describe('booking lookup', () => {
    it('returns 404 when the booking does not exist', async () => {
      expect((await refund(adminToken, { bookingId: NON_EXISTENT_ID })).status).toBe(404);
    });
  });

  describe('bookings that cannot be refunded', () => {
    it('returns 409 for a booking that was never paid', async () => {
      const bookingId = await book(aliceToken, await createEvent());
      expect((await refund(adminToken, { bookingId })).status).toBe(409);
    });

    it('returns 409 for a booking cancelled before it was paid', async () => {
      const bookingId = await book(aliceToken, await createEvent());
      expect((await cancelBooking(aliceToken, bookingId)).status).toBe(200); // guard

      expect((await refund(adminToken, { bookingId })).status).toBe(409);
    });

    it('does not create a refund record for a rejected request', async () => {
      const bookingId = await book(aliceToken, await createEvent());
      const attempt = await refund(adminToken, { bookingId });
      expect(attempt.status).toBe(409); // guard: rejected for the right reason

      expect((await listRefunds(adminToken)).body).toEqual([]);
    });
  });

  describe('duplicate refunds', () => {
    it('returns 409 when the booking has already been refunded', async () => {
      const { bookingId } = await paidBooking();
      expect((await refund(adminToken, { bookingId })).status).toBe(201);

      expect((await refund(adminToken, { bookingId })).status).toBe(409);
    });

    it('returns 409 even when a different admin retries', async () => {
      const { bookingId } = await paidBooking();
      expect((await refund(adminToken, { bookingId })).status).toBe(201);

      expect((await refund(otherAdminToken, { bookingId })).status).toBe(409);
    });

    it('records only one refund and does not change it on retry', async () => {
      const { bookingId } = await paidBooking();
      const first = await refund(adminToken, { bookingId });
      expect(first.status).toBe(201); // guard
      await refund(adminToken, { bookingId });

      const all = await listRefunds(adminToken);
      expect(all.body).toHaveLength(1);
      expect(all.body[0].id).toBe(first.body.id);
    });

    it('refunds only once when two requests arrive at the same time', async () => {
      const { bookingId, paymentId } = await paidBooking();

      const results = await Promise.all([
        refund(adminToken, { bookingId }),
        refund(otherAdminToken, { bookingId }),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect((await listRefunds(adminToken)).body).toHaveLength(1);
      expect((await getPayment(aliceToken, paymentId)).body.status).toBe('refunded');
    });

    it('returns 409 when the booking was already refunded by the customer cancelling it', async () => {
      const { bookingId } = await paidBooking();
      expect((await cancelBooking(aliceToken, bookingId)).status).toBe(200); // guard

      expect((await refund(adminToken, { bookingId })).status).toBe(409);
    });
  });

  describe('gateway failure', () => {
    it('returns 502 and changes nothing when the gateway refuses the refund', async () => {
      const { bookingId, paymentId } = await paidBooking();
      jest.spyOn(gateway, 'refund').mockResolvedValueOnce({ ok: false, reason: 'gateway_down' });

      const res = await refund(adminToken, { bookingId });

      expect(res.status).toBe(502);
      expect((await getPayment(aliceToken, paymentId)).body.status).toBe('succeeded');
      expect((await getBooking(aliceToken, bookingId)).body.status).toBe('paid');
      expect((await listRefunds(adminToken)).body).toEqual([]);
    });

    it('lets the admin retry after a gateway failure', async () => {
      const { bookingId } = await paidBooking();
      jest.spyOn(gateway, 'refund').mockResolvedValueOnce({ ok: false, reason: 'gateway_down' });
      expect((await refund(adminToken, { bookingId })).status).toBe(502);

      expect((await refund(adminToken, { bookingId })).status).toBe(201);
    });
  });
});

describe('refunds created by cancelling a paid booking', () => {
  it("shows up in the customer's refund list", async () => {
    const { bookingId, paymentId } = await paidBooking(aliceToken, { price: 50, quantity: 2 });
    expect((await cancelBooking(aliceToken, bookingId)).status).toBe(200); // guard

    const mine = await listRefunds(aliceToken);
    expect(mine.body).toHaveLength(1);
    expect(mine.body[0]).toMatchObject({ bookingId, paymentId, amount: 100, status: 'succeeded' });
  });

  it('is not created when an unpaid booking is cancelled', async () => {
    const bookingId = await book(aliceToken, await createEvent());
    expect((await cancelBooking(aliceToken, bookingId)).status).toBe(200); // guard

    expect((await listRefunds(aliceToken)).body).toEqual([]);
  });
});

describe('GET /api/refunds', () => {
  it('returns 401 when unauthenticated', async () => {
    expect((await request(app).get('/api/refunds')).status).toBe(401);
  });

  it('returns an empty list when there are no refunds', async () => {
    const res = await listRefunds(aliceToken);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("returns only the customer's own refunds", async () => {
    const alice = await paidBooking(aliceToken);
    const bob = await paidBooking(bobToken);
    expect((await refund(adminToken, { bookingId: alice.bookingId })).status).toBe(201);
    expect((await refund(adminToken, { bookingId: bob.bookingId })).status).toBe(201);

    const res = await listRefunds(aliceToken);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].userId).toBe('user-alice');
  });

  it('returns every refund to an admin, most recent first', async () => {
    const alice = await paidBooking(aliceToken);
    const bob = await paidBooking(bobToken);
    await refund(adminToken, { bookingId: alice.bookingId });
    await refund(adminToken, { bookingId: bob.bookingId });

    const res = await listRefunds(adminToken);
    expect(res.body.map((r: { bookingId: string }) => r.bookingId)).toEqual([bob.bookingId, alice.bookingId]);
  });
});

describe('GET /api/refunds/:id', () => {
  const createdRefund = async () => {
    const { bookingId } = await paidBooking(aliceToken);
    const res = await refund(adminToken, { bookingId });
    if (res.status !== 201) throw new Error(`Test setup failed: refund (${res.status})`);
    return res.body as { id: string };
  };
  const get = (token: string, id: string) =>
    request(app).get(`/api/refunds/${id}`).set('Authorization', bearer(token));

  it('returns 401 when unauthenticated', async () => {
    expect((await request(app).get(`/api/refunds/${NON_EXISTENT_ID}`)).status).toBe(401);
  });

  it('returns the refund to the customer it belongs to', async () => {
    const created = await createdRefund();
    const res = await get(aliceToken, created.id);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(created.id);
  });

  it('returns the refund to an admin', async () => {
    const created = await createdRefund();
    expect((await get(adminToken, created.id)).status).toBe(200);
  });

  it("returns 404 for another customer's refund (does not reveal it exists)", async () => {
    const created = await createdRefund();
    expect((await get(bobToken, created.id)).status).toBe(404);
  });

  it('returns 404 for a well-formed id that does not exist', async () => {
    expect((await get(aliceToken, NON_EXISTENT_ID)).status).toBe(404);
  });

  it('returns 400 for a malformed id', async () => {
    expect((await get(aliceToken, 'not-a-uuid')).status).toBe(400);
  });
});
