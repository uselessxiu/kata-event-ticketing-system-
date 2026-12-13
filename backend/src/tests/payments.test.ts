import request from 'supertest';
import app from '../app';
import { resetBookings } from '../models/booking.model';
import { resetEvents } from '../models/event.model';
import { resetPayments } from '../models/payment.model';
import { bearer, tokenFor } from './helpers/tokens';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString();

const adminToken = tokenFor('admin');
const aliceToken = tokenFor('customer', undefined, 'user-alice');
const bobToken = tokenFor('customer', undefined, 'user-bob');

const NON_EXISTENT_ID = '123e4567-e89b-42d3-a456-426614174000';

// Test tokens mimic a payment provider: the client never sends raw card numbers, only a token.
// 'tok_visa' always succeeds; 'tok_declined' is always declined by the (fake) gateway.
const GOOD_TOKEN = 'tok_visa';
const DECLINED_TOKEN = 'tok_declined';

/** Creates an event (as admin) and a booking on it (as the given user); returns the booking. */
const createBooking = async (
  userToken: string,
  { price = 50, quantity = 2 }: { price?: number; quantity?: number } = {},
) => {
  const event = await request(app)
    .post('/api/events')
    .set('Authorization', bearer(adminToken))
    .send({ title: 'Rock Night', location: 'Berlin', category: 'concert', date: daysFromNow(30), price, capacity: 100 });
  if (event.status !== 201) throw new Error(`Test setup failed: event (${event.status})`);

  const booking = await request(app)
    .post('/api/bookings')
    .set('Authorization', bearer(userToken))
    .send({ eventId: event.body.id, quantity });
  if (booking.status !== 201) throw new Error(`Test setup failed: booking (${booking.status})`);
  return booking.body as { id: string; totalPrice: number };
};

const pay = (token: string, body: Record<string, unknown>) =>
  request(app).post('/api/payments').set('Authorization', bearer(token)).send(body);

const validPayment = (bookingId: string, overrides: Record<string, unknown> = {}) => ({
  bookingId,
  method: 'card',
  token: GOOD_TOKEN,
  ...overrides,
});

beforeEach(() => {
  resetEvents();
  resetBookings();
  resetPayments();
});

describe('POST /api/payments', () => {
  describe('authentication', () => {
    it('returns 401 when no token is provided', async () => {
      const booking = await createBooking(aliceToken);
      const res = await request(app).post('/api/payments').send(validPayment(booking.id));
      expect(res.status).toBe(401);
    });

    it('returns 401 for an invalid token', async () => {
      const booking = await createBooking(aliceToken);
      const res = await request(app)
        .post('/api/payments')
        .set('Authorization', 'Bearer garbage')
        .send(validPayment(booking.id));
      expect(res.status).toBe(401);
    });

    it('does not record a payment for an unauthenticated request', async () => {
      const booking = await createBooking(aliceToken);
      await request(app).post('/api/payments').send(validPayment(booking.id));

      const mine = await request(app).get('/api/payments').set('Authorization', bearer(aliceToken));
      expect(mine.body).toEqual([]);
    });
  });

  describe('successful payment', () => {
    it('processes a payment for the owner\'s booking', async () => {
      const booking = await createBooking(aliceToken, { price: 50, quantity: 2 });

      const res = await pay(aliceToken, validPayment(booking.id));

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        bookingId: booking.id,
        userId: 'user-alice',
        amount: 100,
        currency: 'INR',
        method: 'card',
        status: 'succeeded',
      });
      expect(typeof res.body.id).toBe('string');
    });

    it('accepts the wallet payment method', async () => {
      const booking = await createBooking(aliceToken);
      const res = await pay(aliceToken, validPayment(booking.id, { method: 'wallet' }));
      expect(res.status).toBe(201);
      expect(res.body.method).toBe('wallet');
    });

    it('charges the booking total, ignoring any amount sent by the client', async () => {
      const booking = await createBooking(aliceToken, { price: 50, quantity: 2 });

      const res = await pay(aliceToken, validPayment(booking.id, { amount: 1 }));

      expect(res.status).toBe(201);
      expect(res.body.amount).toBe(100);
    });

    it('marks the booking as paid', async () => {
      const booking = await createBooking(aliceToken);
      await pay(aliceToken, validPayment(booking.id));

      const res = await request(app)
        .get(`/api/bookings/${booking.id}`)
        .set('Authorization', bearer(aliceToken));
      expect(res.body.status).toBe('paid');
    });

    it('never returns or stores the payment token', async () => {
      const booking = await createBooking(aliceToken);
      const res = await pay(aliceToken, validPayment(booking.id));

      expect(res.status).toBe(201); // guard: a failed request would trivially contain no token
      expect(res.body).not.toHaveProperty('token');
      expect(JSON.stringify(res.body)).not.toContain(GOOD_TOKEN);
    });
  });

  describe('validation', () => {
    it.each(['bookingId', 'method', 'token'])('returns 400 when %s is missing', async (field) => {
      const booking = await createBooking(aliceToken);
      const body: Record<string, unknown> = validPayment(booking.id);
      delete body[field];

      expect((await pay(aliceToken, body)).status).toBe(400);
    });

    it.each(['abc', '12345', 123, null])('returns 400 for malformed bookingId %p', async (bookingId) => {
      expect((await pay(aliceToken, validPayment(bookingId as string))).status).toBe(400);
    });

    it.each(['bitcoin', 'CARD', '', 42])('returns 400 for unsupported method %p', async (method) => {
      const booking = await createBooking(aliceToken);
      expect((await pay(aliceToken, validPayment(booking.id, { method }))).status).toBe(400);
    });

    it.each(['', '   ', 42, null])('returns 400 for invalid token %p', async (token) => {
      const booking = await createBooking(aliceToken);
      expect((await pay(aliceToken, validPayment(booking.id, { token }))).status).toBe(400);
    });

    it('validates the body before looking up the booking', async () => {
      // A bad method on a non-existent booking is a 400, not a 404.
      const res = await pay(aliceToken, validPayment(NON_EXISTENT_ID, { method: 'bitcoin' }));
      expect(res.status).toBe(400);
    });
  });

  describe('booking lookup', () => {
    it('returns 404 when the booking does not exist', async () => {
      const res = await pay(aliceToken, validPayment(NON_EXISTENT_ID));
      expect(res.status).toBe(404);
    });

    it("returns 404 when paying for another user's booking (does not reveal it exists)", async () => {
      const booking = await createBooking(aliceToken);
      const res = await pay(bobToken, validPayment(booking.id));
      expect(res.status).toBe(404);
    });

    it("does not mark another user's booking as paid after a rejected attempt", async () => {
      const booking = await createBooking(aliceToken);
      const attempt = await pay(bobToken, validPayment(booking.id));
      expect(attempt.status).toBe(404); // guard: the attempt must be rejected for the right reason

      const res = await request(app)
        .get(`/api/bookings/${booking.id}`)
        .set('Authorization', bearer(aliceToken));
      expect(res.body.status).toBe('confirmed');
    });
  });

  describe('duplicate payments', () => {
    it('returns 409 when the booking has already been paid', async () => {
      const booking = await createBooking(aliceToken);
      expect((await pay(aliceToken, validPayment(booking.id))).status).toBe(201);

      const res = await pay(aliceToken, validPayment(booking.id));
      expect(res.status).toBe(409);
    });

    it('records only one payment for a booking', async () => {
      const booking = await createBooking(aliceToken);
      await pay(aliceToken, validPayment(booking.id));
      await pay(aliceToken, validPayment(booking.id));

      const mine = await request(app).get('/api/payments').set('Authorization', bearer(aliceToken));
      expect(mine.body).toHaveLength(1);
    });

    it('charges only once when two requests arrive at the same time', async () => {
      const booking = await createBooking(aliceToken);

      const results = await Promise.all([
        pay(aliceToken, validPayment(booking.id)),
        pay(aliceToken, validPayment(booking.id)),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    });
  });

  describe('declined payments', () => {
    it('returns 402 when the gateway declines the payment', async () => {
      const booking = await createBooking(aliceToken);
      const res = await pay(aliceToken, validPayment(booking.id, { token: DECLINED_TOKEN }));
      expect(res.status).toBe(402);
    });

    it('leaves the booking unpaid and records no payment after a decline', async () => {
      const booking = await createBooking(aliceToken);
      await pay(aliceToken, validPayment(booking.id, { token: DECLINED_TOKEN }));

      const bookingRes = await request(app)
        .get(`/api/bookings/${booking.id}`)
        .set('Authorization', bearer(aliceToken));
      const payments = await request(app).get('/api/payments').set('Authorization', bearer(aliceToken));

      expect(bookingRes.body.status).toBe('confirmed');
      expect(payments.body).toEqual([]);
    });

    it('lets the user retry with a valid token after a decline', async () => {
      const booking = await createBooking(aliceToken);
      await pay(aliceToken, validPayment(booking.id, { token: DECLINED_TOKEN }));

      const retry = await pay(aliceToken, validPayment(booking.id));
      expect(retry.status).toBe(201);
    });
  });
});

describe('GET /api/payments (current user)', () => {
  it('returns 401 when unauthenticated', async () => {
    expect((await request(app).get('/api/payments')).status).toBe(401);
  });

  it('returns an empty list when the user has no payments', async () => {
    const res = await request(app).get('/api/payments').set('Authorization', bearer(aliceToken));
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("returns only the user's own payments", async () => {
    const aliceBooking = await createBooking(aliceToken);
    const bobBooking = await createBooking(bobToken);
    await pay(aliceToken, validPayment(aliceBooking.id));
    await pay(bobToken, validPayment(bobBooking.id));

    const res = await request(app).get('/api/payments').set('Authorization', bearer(aliceToken));

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ userId: 'user-alice', bookingId: aliceBooking.id });
  });

  it('lists the most recent payment first', async () => {
    const first = await createBooking(aliceToken);
    const second = await createBooking(aliceToken);
    await pay(aliceToken, validPayment(first.id));
    await pay(aliceToken, validPayment(second.id));

    const res = await request(app).get('/api/payments').set('Authorization', bearer(aliceToken));
    expect(res.body.map((p: { bookingId: string }) => p.bookingId)).toEqual([second.id, first.id]);
  });
});

describe('GET /api/payments/:id', () => {
  it('returns 401 when unauthenticated', async () => {
    expect((await request(app).get(`/api/payments/${NON_EXISTENT_ID}`)).status).toBe(401);
  });

  it('returns the payment to its owner', async () => {
    const booking = await createBooking(aliceToken);
    const created = await pay(aliceToken, validPayment(booking.id));

    const res = await request(app)
      .get(`/api/payments/${created.body.id}`)
      .set('Authorization', bearer(aliceToken));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: created.body.id, bookingId: booking.id, amount: booking.totalPrice });
  });

  it("returns 404 for another user's payment (does not reveal it exists)", async () => {
    const booking = await createBooking(aliceToken);
    const created = await pay(aliceToken, validPayment(booking.id));

    const res = await request(app)
      .get(`/api/payments/${created.body.id}`)
      .set('Authorization', bearer(bobToken));
    expect(res.status).toBe(404);
  });

  it('returns 404 for a well-formed id that does not exist', async () => {
    const res = await request(app)
      .get(`/api/payments/${NON_EXISTENT_ID}`)
      .set('Authorization', bearer(aliceToken));
    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed id', async () => {
    const res = await request(app).get('/api/payments/not-a-uuid').set('Authorization', bearer(aliceToken));
    expect(res.status).toBe(400);
  });
});
