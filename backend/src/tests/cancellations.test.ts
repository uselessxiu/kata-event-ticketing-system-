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

/** Pays for a booking and returns the payment id. */
const payFor = async (userToken: string, bookingId: string): Promise<string> => {
  const res = await request(app)
    .post('/api/payments')
    .set('Authorization', bearer(userToken))
    .send({ bookingId, method: 'card', token: 'tok_visa' });
  if (res.status !== 201) throw new Error(`Test setup failed: payment (${res.status})`);
  return res.body.id;
};

const cancel = (userToken: string, bookingId: string) =>
  request(app).post(`/api/bookings/${bookingId}/cancel`).set('Authorization', bearer(userToken));

const getBooking = (userToken: string, bookingId: string) =>
  request(app).get(`/api/bookings/${bookingId}`).set('Authorization', bearer(userToken));

const getPayment = (userToken: string, paymentId: string) =>
  request(app).get(`/api/payments/${paymentId}`).set('Authorization', bearer(userToken));

beforeEach(() => {
  resetEvents();
  resetBookings();
  resetPayments();
});

describe('POST /api/bookings/:id/cancel', () => {
  describe('authentication', () => {
    it('returns 401 when no token is provided', async () => {
      const bookingId = await book(aliceToken, await createEvent());
      const res = await request(app).post(`/api/bookings/${bookingId}/cancel`);
      expect(res.status).toBe(401);
    });

    it('returns 401 for an invalid token', async () => {
      const bookingId = await book(aliceToken, await createEvent());
      const res = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', 'Bearer garbage');
      expect(res.status).toBe(401);
    });

    it('leaves the booking untouched when the request is unauthenticated', async () => {
      const bookingId = await book(aliceToken, await createEvent());
      const attempt = await request(app).post(`/api/bookings/${bookingId}/cancel`);
      expect(attempt.status).toBe(401); // guard: must be rejected for the right reason

      expect((await getBooking(aliceToken, bookingId)).body.status).toBe('confirmed');
    });
  });

  describe('valid cancellation', () => {
    it("cancels the owner's unpaid booking", async () => {
      const bookingId = await book(aliceToken, await createEvent());

      const res = await cancel(aliceToken, bookingId);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: bookingId, status: 'cancelled' });
      expect(typeof res.body.cancelledAt).toBe('string');
    });

    it('keeps the cancelled booking in the user history', async () => {
      const bookingId = await book(aliceToken, await createEvent());
      expect((await cancel(aliceToken, bookingId)).status).toBe(200);

      const list = await request(app).get('/api/bookings').set('Authorization', bearer(aliceToken));
      expect(list.body).toHaveLength(1);
      expect(list.body[0]).toMatchObject({ id: bookingId, status: 'cancelled' });
    });

    it('frees the tickets so the event can be booked again', async () => {
      const eventId = await createEvent({ capacity: 2 });
      const bookingId = await book(aliceToken, eventId, 2);

      const full = await request(app)
        .post('/api/bookings')
        .set('Authorization', bearer(bobToken))
        .send({ eventId, quantity: 1 });
      expect(full.status).toBe(409);

      expect((await cancel(aliceToken, bookingId)).status).toBe(200);

      const again = await request(app)
        .post('/api/bookings')
        .set('Authorization', bearer(bobToken))
        .send({ eventId, quantity: 2 });
      expect(again.status).toBe(201);
    });
  });

  describe('paid bookings (refunds)', () => {
    it('cancels a paid booking and refunds its payment', async () => {
      const bookingId = await book(aliceToken, await createEvent({ price: 50 }), 2);
      const paymentId = await payFor(aliceToken, bookingId);

      const res = await cancel(aliceToken, bookingId);
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('cancelled');

      const payment = await getPayment(aliceToken, paymentId);
      expect(payment.body).toMatchObject({ id: paymentId, status: 'refunded', amount: 100 });
    });

    it('does not touch payments when an unpaid booking is cancelled', async () => {
      const bookingId = await book(aliceToken, await createEvent());
      expect((await cancel(aliceToken, bookingId)).status).toBe(200); // guard: the cancel must succeed

      const payments = await request(app).get('/api/payments').set('Authorization', bearer(aliceToken));
      expect(payments.body).toEqual([]);
    });

    it('refunds only the cancelled booking, not the same user\'s other payments', async () => {
      const eventId = await createEvent();
      const first = await book(aliceToken, eventId);
      const second = await book(aliceToken, eventId);
      const firstPayment = await payFor(aliceToken, first);
      const secondPayment = await payFor(aliceToken, second);

      expect((await cancel(aliceToken, first)).status).toBe(200);

      expect((await getPayment(aliceToken, firstPayment)).body.status).toBe('refunded');
      expect((await getPayment(aliceToken, secondPayment)).body.status).toBe('succeeded');
    });

    it('does not allow paying for a cancelled booking', async () => {
      const bookingId = await book(aliceToken, await createEvent());
      expect((await cancel(aliceToken, bookingId)).status).toBe(200);

      const res = await request(app)
        .post('/api/payments')
        .set('Authorization', bearer(aliceToken))
        .send({ bookingId, method: 'card', token: 'tok_visa' });
      expect(res.status).toBe(409);
    });
  });

  describe('duplicate cancellations', () => {
    it('returns 409 when the booking is already cancelled', async () => {
      const bookingId = await book(aliceToken, await createEvent());
      expect((await cancel(aliceToken, bookingId)).status).toBe(200);

      expect((await cancel(aliceToken, bookingId)).status).toBe(409);
    });

    it('does not free the tickets a second time', async () => {
      const eventId = await createEvent({ capacity: 1 });
      const bookingId = await book(aliceToken, eventId);
      expect((await cancel(aliceToken, bookingId)).status).toBe(200);
      expect((await cancel(aliceToken, bookingId)).status).toBe(409);

      const post = (token: string) =>
        request(app).post('/api/bookings').set('Authorization', bearer(token)).send({ eventId, quantity: 1 });
      expect((await post(bobToken)).status).toBe(201); // the one freed seat
      expect((await post(aliceToken)).status).toBe(409); // not two
    });

    it('does not refund a payment twice', async () => {
      const bookingId = await book(aliceToken, await createEvent());
      const paymentId = await payFor(aliceToken, bookingId);
      expect((await cancel(aliceToken, bookingId)).status).toBe(200);
      const refundedAt = (await getPayment(aliceToken, paymentId)).body.refundedAt;
      expect(typeof refundedAt).toBe('string');

      expect((await cancel(aliceToken, bookingId)).status).toBe(409);
      expect((await getPayment(aliceToken, paymentId)).body.refundedAt).toBe(refundedAt);
    });

    it('cancels and refunds only once when two requests arrive at the same time', async () => {
      const bookingId = await book(aliceToken, await createEvent());
      const paymentId = await payFor(aliceToken, bookingId);

      const results = await Promise.all([cancel(aliceToken, bookingId), cancel(aliceToken, bookingId)]);

      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect((await getPayment(aliceToken, paymentId)).body.status).toBe('refunded');
    });
  });

  describe('booking lookup', () => {
    it('returns 404 when the booking does not exist', async () => {
      expect((await cancel(aliceToken, NON_EXISTENT_ID)).status).toBe(404);
    });

    it('returns 400 for a malformed booking id', async () => {
      expect((await cancel(aliceToken, 'not-a-uuid')).status).toBe(400);
    });

    it("returns 404 when cancelling another user's booking", async () => {
      const bookingId = await book(aliceToken, await createEvent());
      expect((await cancel(bobToken, bookingId)).status).toBe(404);
    });

    it("leaves another user's booking and payment untouched after a rejected attempt", async () => {
      const bookingId = await book(aliceToken, await createEvent());
      const paymentId = await payFor(aliceToken, bookingId);

      const attempt = await cancel(bobToken, bookingId);
      expect(attempt.status).toBe(404); // guard: rejected for the right reason

      expect((await getBooking(aliceToken, bookingId)).body.status).toBe('paid');
      expect((await getPayment(aliceToken, paymentId)).body.status).toBe('succeeded');
    });

    it('does not treat an admin as the booking owner', async () => {
      const bookingId = await book(aliceToken, await createEvent());
      expect((await cancel(adminToken, bookingId)).status).toBe(404);
    });
  });
});
