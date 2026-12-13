import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../app';
import { resetEvents } from '../models/event.model';
import { bearer, tokenFor } from './helpers/tokens';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString();

const validEvent = (overrides: Record<string, unknown> = {}) => ({
  title: 'Rock Night',
  description: 'An evening of live rock',
  category: 'music',
  location: 'Berlin',
  date: daysFromNow(30),
  price: 49.5,
  capacity: 500,
  ...overrides,
});

const adminToken = tokenFor('admin');
const customerToken = tokenFor('customer');
const organizerToken = tokenFor('organizer');

const createAsAdmin = (body: Record<string, unknown>) =>
  request(app).post('/api/events').set('Authorization', bearer(adminToken)).send(body);

const NON_EXISTENT_ID = '123e4567-e89b-42d3-a456-426614174000';

beforeEach(() => {
  resetEvents();
});

describe('POST /api/events', () => {
  describe('authorization', () => {
    it('creates an event when called by an admin', async () => {
      const res = await createAsAdmin(validEvent());

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        title: 'Rock Night',
        location: 'Berlin',
        price: 49.5,
        capacity: 500,
      });
      expect(typeof res.body.id).toBe('string');
    });

    it('returns 401 when no token is provided', async () => {
      const res = await request(app).post('/api/events').send(validEvent());
      expect(res.status).toBe(401);
    });

    it('returns 401 for a malformed token', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', 'Bearer not-a-real-token')
        .send(validEvent());
      expect(res.status).toBe(401);
    });

    it('returns 401 for a token signed with the wrong secret', async () => {
      const forged = jwt.sign({ sub: 'x', role: 'admin' }, 'some-other-secret');
      const res = await request(app).post('/api/events').set('Authorization', bearer(forged)).send(validEvent());
      expect(res.status).toBe(401);
    });

    it('returns 401 for an expired token', async () => {
      const expired = tokenFor('admin', { expiresIn: -60 });
      const res = await request(app).post('/api/events').set('Authorization', bearer(expired)).send(validEvent());
      expect(res.status).toBe(401);
    });

    it('returns 403 when called by a customer', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', bearer(customerToken))
        .send(validEvent());
      expect(res.status).toBe(403);
    });

    it('creates an event when called by an organizer', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', bearer(organizerToken))
        .send(validEvent());
      expect(res.status).toBe(201);
    });

    it('checks authorization before validating the body', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', bearer(customerToken))
        .send({});
      expect(res.status).toBe(403);
    });
  });

  describe('validation', () => {
    it.each(['title', 'date', 'location', 'price', 'capacity'])('returns 400 when %s is missing', async (field) => {
      const body: Record<string, unknown> = validEvent();
      delete body[field];

      const res = await createAsAdmin(body);
      expect(res.status).toBe(400);
    });

    it('returns 400 for an empty title', async () => {
      expect((await createAsAdmin(validEvent({ title: '   ' }))).status).toBe(400);
    });

    it('returns 400 for an unparseable date', async () => {
      expect((await createAsAdmin(validEvent({ date: 'next friday' }))).status).toBe(400);
    });

    it('returns 400 for a date in the past', async () => {
      expect((await createAsAdmin(validEvent({ date: daysFromNow(-1) }))).status).toBe(400);
    });

    it('returns 400 for a negative price', async () => {
      expect((await createAsAdmin(validEvent({ price: -5 }))).status).toBe(400);
    });

    it('returns 400 when price is not a number', async () => {
      expect((await createAsAdmin(validEvent({ price: 'free' }))).status).toBe(400);
    });

    it.each([0, -10, 1.5, '100'])('returns 400 for invalid capacity %p', async (capacity) => {
      expect((await createAsAdmin(validEvent({ capacity }))).status).toBe(400);
    });

    it('accepts a free event (price 0)', async () => {
      const res = await createAsAdmin(validEvent({ price: 0 }));
      expect(res.status).toBe(201);
      expect(res.body.price).toBe(0);
    });

    it('does not persist an event that failed validation', async () => {
      await createAsAdmin(validEvent({ price: -1 }));

      const list = await request(app).get('/api/events');
      expect(list.body).toHaveLength(0);
    });
  });
});

describe('GET /api/events', () => {
  it('is public and returns an empty list when there are no events', async () => {
    const res = await request(app).get('/api/events');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('returns created events without requiring authentication', async () => {
    await createAsAdmin(validEvent({ title: 'Event A' }));
    await createAsAdmin(validEvent({ title: 'Event B' }));

    const res = await request(app).get('/api/events');

    expect(res.status).toBe(200);
    expect(res.body.map((e: { title: string }) => e.title).sort()).toEqual(['Event A', 'Event B']);
  });

  it('returns events ordered by date, soonest first', async () => {
    await createAsAdmin(validEvent({ title: 'Later', date: daysFromNow(60) }));
    await createAsAdmin(validEvent({ title: 'Sooner', date: daysFromNow(10) }));

    const res = await request(app).get('/api/events');
    expect(res.body.map((e: { title: string }) => e.title)).toEqual(['Sooner', 'Later']);
  });

  describe('filtering', () => {
    beforeEach(async () => {
      await createAsAdmin(
        validEvent({ title: 'Jazz Evening', category: 'music', location: 'Berlin', price: 20, date: daysFromNow(10) }),
      );
      await createAsAdmin(
        validEvent({ title: 'Tech Summit', category: 'conference', location: 'London', price: 200, date: daysFromNow(40) }),
      );
      await createAsAdmin(
        validEvent({ title: 'Street Food Fair', category: 'food', location: 'Berlin', price: 0, date: daysFromNow(70) }),
      );
    });

    const titles = (body: Array<{ title: string }>) => body.map((e) => e.title).sort();

    it('filters by category', async () => {
      const res = await request(app).get('/api/events').query({ category: 'music' });
      expect(res.status).toBe(200);
      expect(titles(res.body)).toEqual(['Jazz Evening']);
    });

    it('filters by location, case-insensitively', async () => {
      const res = await request(app).get('/api/events').query({ location: 'berlin' });
      expect(titles(res.body)).toEqual(['Jazz Evening', 'Street Food Fair']);
    });

    it('filters by price range', async () => {
      const res = await request(app).get('/api/events').query({ minPrice: 10, maxPrice: 100 });
      expect(titles(res.body)).toEqual(['Jazz Evening']);
    });

    it('includes free events when maxPrice is 0', async () => {
      const res = await request(app).get('/api/events').query({ maxPrice: 0 });
      expect(titles(res.body)).toEqual(['Street Food Fair']);
    });

    it('filters by date range', async () => {
      const res = await request(app)
        .get('/api/events')
        .query({ from: daysFromNow(20), to: daysFromNow(50) });
      expect(titles(res.body)).toEqual(['Tech Summit']);
    });

    it('searches title with q, case-insensitively', async () => {
      const res = await request(app).get('/api/events').query({ q: 'SUMMIT' });
      expect(titles(res.body)).toEqual(['Tech Summit']);
    });

    it('combines filters with AND semantics', async () => {
      const res = await request(app).get('/api/events').query({ location: 'Berlin', maxPrice: 10 });
      expect(titles(res.body)).toEqual(['Street Food Fair']);
    });

    it('returns an empty list when nothing matches', async () => {
      const res = await request(app).get('/api/events').query({ category: 'sports' });
      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it.each([
      ['non-numeric minPrice', { minPrice: 'cheap' }],
      ['negative maxPrice', { maxPrice: -1 }],
      ['minPrice greater than maxPrice', { minPrice: 100, maxPrice: 10 }],
      ['unparseable from date', { from: 'soon' }],
      ['from after to', { from: daysFromNow(50), to: daysFromNow(10) }],
    ])('returns 400 for %s', async (_label, query) => {
      const res = await request(app).get('/api/events').query(query);
      expect(res.status).toBe(400);
    });
  });
});

describe('GET /api/events/:id', () => {
  it('returns the event for an existing id, without authentication', async () => {
    const created = await createAsAdmin(validEvent({ title: 'Findable' }));

    const res = await request(app).get(`/api/events/${created.body.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: created.body.id, title: 'Findable' });
  });

  it('returns 404 for a well-formed id that does not exist', async () => {
    const res = await request(app).get(`/api/events/${NON_EXISTENT_ID}`);
    expect(res.status).toBe(404);
  });

  it.each(['abc', '12345', 'not-a-uuid', '123e4567-e89b-42d3-a456-42661417400'])(
    'returns 400 for malformed id %p',
    async (id) => {
      const res = await request(app).get(`/api/events/${id}`);
      expect(res.status).toBe(400);
    },
  );
});
