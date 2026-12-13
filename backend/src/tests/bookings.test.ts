import request from 'supertest';
import app from '../app';
import { resetBookings } from '../models/booking.model';
import { resetEvents } from '../models/event.model';
import { bearer, tokenFor } from './helpers/tokens';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString();

const adminToken = tokenFor('admin');
const aliceToken = tokenFor('customer', undefined, 'user-alice');
const bobToken = tokenFor('customer', undefined, 'user-bob');

const NON_EXISTENT_ID = '123e4567-e89b-42d3-a456-426614174000';

/** Creates an event through the real API (as an admin) and returns its id. */
const createEvent = async (overrides: Record<string, unknown> = {}): Promise<string> => {
  const res = await request(app)
    .post('/api/events')
    .set('Authorization', bearer(adminToken))
    .send({
      title: 'Rock Night',
      location: 'Berlin',
      category: 'concert',
      date: daysFromNow(30),
      price: 50,
      capacity: 10,
      ...overrides,
    });
  if (res.status !== 201) throw new Error(`Test setup failed: could not create event (${res.status})`);
  return res.body.id;
};

const book = (token: string, body: Record<string, unknown>) =>
  request(app).post('/api/bookings').set('Authorization', bearer(token)).send(body);

beforeEach(() => {
  resetEvents();
  resetBookings();
});

describe('POST /api/bookings', () => {
  describe('authentication', () => {
    it('returns 401 when no token is provided', async () => {
      const eventId = await createEvent();
      const res = await request(app).post('/api/bookings').send({ eventId, quantity: 1 });
      expect(res.status).toBe(401);
    });

    it('returns 401 for an invalid token', async () => {
      const eventId = await createEvent();
      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', 'Bearer garbage')
        .send({ eventId, quantity: 1 });
      expect(res.status).toBe(401);
    });

    it('does not create a booking for an unauthenticated request', async () => {
      const eventId = await createEvent();
      await request(app).post('/api/bookings').send({ eventId, quantity: 1 });

      const mine = await request(app).get('/api/bookings').set('Authorization', bearer(aliceToken));
      expect(mine.body).toEqual([]);
    });
  });

  describe('successful booking', () => {
    it('creates a booking when capacity is available', async () => {
      const eventId = await createEvent({ price: 50, capacity: 10 });

      const res = await book(aliceToken, { eventId, quantity: 2 });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        eventId,
        userId: 'user-alice',
        quantity: 2,
        totalPrice: 100,
        status: 'confirmed',
      });
      expect(typeof res.body.id).toBe('string');
    });

    it('defaults quantity to 1 when omitted', async () => {
      const eventId = await createEvent({ price: 50 });

      const res = await book(aliceToken, { eventId });

      expect(res.status).toBe(201);
      expect(res.body.quantity).toBe(1);
      expect(res.body.totalPrice).toBe(50);
    });

    it('prices a free event at 0', async () => {
      const eventId = await createEvent({ price: 0 });
      const res = await book(aliceToken, { eventId, quantity: 3 });
      expect(res.status).toBe(201);
      expect(res.body.totalPrice).toBe(0);
    });

    it('allows booking exactly the remaining capacity', async () => {
      const eventId = await createEvent({ capacity: 5 });
      const res = await book(aliceToken, { eventId, quantity: 5 });
      expect(res.status).toBe(201);
    });

    it('lets different users book the same event until it is full', async () => {
      const eventId = await createEvent({ capacity: 2 });

      expect((await book(aliceToken, { eventId, quantity: 1 })).status).toBe(201);
      expect((await book(bobToken, { eventId, quantity: 1 })).status).toBe(201);
    });
  });

  describe('event lookup', () => {
    it('returns 404 when the event does not exist', async () => {
      const res = await book(aliceToken, { eventId: NON_EXISTENT_ID, quantity: 1 });
      expect(res.status).toBe(404);
    });
  });

  describe('capacity', () => {
    it('returns 409 when the event is sold out', async () => {
      const eventId = await createEvent({ capacity: 2 });
      await book(aliceToken, { eventId, quantity: 2 });

      const res = await book(bobToken, { eventId, quantity: 1 });
      expect(res.status).toBe(409);
    });

    it('returns 409 when the quantity exceeds the remaining tickets', async () => {
      const eventId = await createEvent({ capacity: 5 });
      await book(aliceToken, { eventId, quantity: 3 });

      const res = await book(bobToken, { eventId, quantity: 3 });
      expect(res.status).toBe(409);
    });

    it('returns 409 when a single request asks for more than the total capacity', async () => {
      const eventId = await createEvent({ capacity: 5 });
      const res = await book(aliceToken, { eventId, quantity: 6 });
      expect(res.status).toBe(409);
    });

    it('does not record a booking that was rejected for capacity', async () => {
      const eventId = await createEvent({ capacity: 1 });
      await book(aliceToken, { eventId, quantity: 1 });
      await book(bobToken, { eventId, quantity: 1 });

      const bobs = await request(app).get('/api/bookings').set('Authorization', bearer(bobToken));
      expect(bobs.body).toEqual([]);
    });

    it('never oversells when requests arrive at the same time', async () => {
      const eventId = await createEvent({ capacity: 2 });

      const results = await Promise.all(
        [aliceToken, bobToken, aliceToken].map((token) => book(token, { eventId, quantity: 1 })),
      );

      const statuses = results.map((r) => r.status).sort();
      expect(statuses).toEqual([201, 201, 409]);
    });
  });

  describe('validation', () => {
    it('returns 400 when eventId is missing', async () => {
      expect((await book(aliceToken, { quantity: 1 })).status).toBe(400);
    });

    it.each(['abc', '12345', 123, null])('returns 400 for malformed eventId %p', async (eventId) => {
      expect((await book(aliceToken, { eventId, quantity: 1 })).status).toBe(400);
    });

    it.each([0, -1, 1.5, '2', null])('returns 400 for invalid quantity %p', async (quantity) => {
      const eventId = await createEvent();
      expect((await book(aliceToken, { eventId, quantity })).status).toBe(400);
    });

    it('validates the body before looking up the event', async () => {
      // A bad quantity on a non-existent event is a 400, not a 404.
      const res = await book(aliceToken, { eventId: NON_EXISTENT_ID, quantity: -1 });
      expect(res.status).toBe(400);
    });
  });
});

describe('GET /api/bookings (current user)', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(app).get('/api/bookings');
    expect(res.status).toBe(401);
  });

  it('returns an empty list when the user has no bookings', async () => {
    const res = await request(app).get('/api/bookings').set('Authorization', bearer(aliceToken));
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("returns the user's bookings", async () => {
    const eventA = await createEvent({ title: 'Event A' });
    const eventB = await createEvent({ title: 'Event B' });
    await book(aliceToken, { eventId: eventA, quantity: 1 });
    await book(aliceToken, { eventId: eventB, quantity: 2 });

    const res = await request(app).get('/api/bookings').set('Authorization', bearer(aliceToken));

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body.map((b: { eventId: string }) => b.eventId).sort()).toEqual([eventA, eventB].sort());
  });

  it("does not include other users' bookings", async () => {
    const eventId = await createEvent();
    await book(aliceToken, { eventId, quantity: 1 });
    await book(bobToken, { eventId, quantity: 1 });

    const res = await request(app).get('/api/bookings').set('Authorization', bearer(aliceToken));

    expect(res.body).toHaveLength(1);
    expect(res.body[0].userId).toBe('user-alice');
  });

  it('lists the most recent booking first', async () => {
    const eventA = await createEvent({ title: 'First' });
    const eventB = await createEvent({ title: 'Second' });
    await book(aliceToken, { eventId: eventA, quantity: 1 });
    await book(aliceToken, { eventId: eventB, quantity: 1 });

    const res = await request(app).get('/api/bookings').set('Authorization', bearer(aliceToken));
    expect(res.body.map((b: { eventId: string }) => b.eventId)).toEqual([eventB, eventA]);
  });
});

describe('GET /api/bookings/:id', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(app).get(`/api/bookings/${NON_EXISTENT_ID}`);
    expect(res.status).toBe(401);
  });

  it('returns the booking to its owner', async () => {
    const eventId = await createEvent();
    const created = await book(aliceToken, { eventId, quantity: 2 });

    const res = await request(app)
      .get(`/api/bookings/${created.body.id}`)
      .set('Authorization', bearer(aliceToken));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: created.body.id, eventId, quantity: 2 });
  });

  it("returns 404 for another user's booking (does not reveal it exists)", async () => {
    const eventId = await createEvent();
    const created = await book(aliceToken, { eventId, quantity: 1 });

    const res = await request(app)
      .get(`/api/bookings/${created.body.id}`)
      .set('Authorization', bearer(bobToken));

    expect(res.status).toBe(404);
  });

  it('returns 404 for a well-formed id that does not exist', async () => {
    const res = await request(app)
      .get(`/api/bookings/${NON_EXISTENT_ID}`)
      .set('Authorization', bearer(aliceToken));
    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed id', async () => {
    const res = await request(app).get('/api/bookings/not-a-uuid').set('Authorization', bearer(aliceToken));
    expect(res.status).toBe(400);
  });
});
