import request from 'supertest';
import app from '../app';
import { resetBookings } from '../models/booking.model';
import { resetEvents, updateEvent } from '../models/event.model';
import { as, createEvent } from './helpers/api';
import { tokenFor } from './helpers/tokens';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString();
const admin = tokenFor('admin');
const organizer = tokenFor('organizer');
const alice = tokenFor('customer', undefined, 'user-alice');
const bob = tokenFor('customer', undefined, 'user-bob');
const UNKNOWN_ID = '123e4567-e89b-42d3-a456-426614174000';

const seatsLeft = async (eventId: string): Promise<number> =>
  (await request(app).get(`/api/events/${eventId}`)).body.ticketsRemaining;
const book = (eventId: string, body: object, token = alice) => as(token).post(`/api/events/${eventId}/book`, body);

beforeEach(() => {
  resetEvents();
  resetBookings();
});

describe('GET /api/events/search', () => {
  const titles = async (query: string): Promise<string[]> => {
    const res = await request(app).get(`/api/events/search?${query}`);
    expect(res.status).toBe(200);
    return res.body.map((e: { title: string }) => e.title);
  };

  beforeEach(async () => {
    await createEvent({ title: 'Rock Night', location: 'Town Hall, Pune', category: 'concert', price: 500, date: daysFromNow(10) });
    await createEvent({ title: 'Cloud Summit', location: 'Salt Lake, Kolkata', category: 'conference', price: 1500, date: daysFromNow(40) });
  });

  it.each([
    ['name=rock', ['Rock Night']],
    ['venue=kolkata', ['Cloud Summit']],
    ['category=Concert', ['Rock Night']],
    ['minPrice=1000', ['Cloud Summit']],
    ['maxPrice=1000', ['Rock Night']],
    ['name=summit&venue=pune', []],
  ])('finds by %s', async (query, expected) => {
    expect(await titles(query)).toEqual(expected);
  });

  it('finds by date range', async () => {
    expect(await titles(`from=${daysFromNow(20)}&to=${daysFromNow(50)}`)).toEqual(['Cloud Summit']);
  });

  it('leaves out events that are over', async () => {
    const past = await createEvent({ title: 'Old Show' });
    updateEvent(past, { date: daysFromNow(-1) }); // the API does not accept a past date
    expect(await titles('')).toEqual(['Rock Night', 'Cloud Summit']);
  });

  it.each(['minPrice=abc', 'from=yesterday', 'minPrice=10&maxPrice=5'])('rejects %s', async (query) => {
    expect((await request(app).get(`/api/events/search?${query}`)).status).toBe(400);
  });
});

describe('PUT /api/events/:id', () => {
  it('lets an admin update an event', async () => {
    const id = await createEvent();
    const res = await as(admin).put(`/api/events/${id}`, { title: 'New Name', price: 300 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: 'New Name', price: 300, location: 'Pune' });
  });

  it('refuses customers and bad values', async () => {
    const id = await createEvent();
    expect((await as(alice).put(`/api/events/${id}`, { title: 'Mine' })).status).toBe(403);
    expect((await request(app).put(`/api/events/${id}`).send({ title: 'Mine' })).status).toBe(401);
    expect((await as(admin).put(`/api/events/${id}`, { price: -1 })).status).toBe(400);
  });
});

describe('POST /api/events/:id/book', () => {
  it('books the tickets and takes them off the seats available', async () => {
    const id = await createEvent({ price: 250, capacity: 10 });
    const res = await book(id, { tickets: 2 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ eventId: id, userId: 'user-alice', tickets: 2, totalPrice: 500, status: 'confirmed' });
    expect(res.body.createdAt).toEqual(expect.any(String));
    expect(await seatsLeft(id)).toBe(8);
  });

  it.each([{}, { tickets: 0 }, { tickets: -1 }, { tickets: 1.5 }, { tickets: '2' }, { tickets: 11 }])(
    'rejects %p and changes no seats',
    async (body) => {
      const id = await createEvent({ price: 0, capacity: 10 });
      const res = await book(id, body);

      expect([400, 409]).toContain(res.status);
      expect(res.body.message).toEqual(expect.any(String));
      expect(await seatsLeft(id)).toBe(10);
    },
  );

  it('refuses an event that has passed', async () => {
    const id = await createEvent();
    updateEvent(id, { date: daysFromNow(-1) });
    expect((await book(id, { tickets: 1 })).status).toBe(409);
  });

  it('needs a login, a buyer account and a real event', async () => {
    const id = await createEvent();
    expect((await request(app).post(`/api/events/${id}/book`).send({ tickets: 1 })).status).toBe(401);
    expect((await book(id, { tickets: 1 }, organizer)).status).toBe(403);
    expect((await book(UNKNOWN_ID, { tickets: 1 })).status).toBe(404);
    expect((await book('nope', { tickets: 1 })).status).toBe(400);
  });
});

describe('POST /api/events/:id/add-seats', () => {
  const addSeats = (eventId: string, body: object, token = admin) => as(token).post(`/api/events/${eventId}/add-seats`, body);

  it('adds to the seats of an event, even a sold out one', async () => {
    const id = await createEvent({ price: 0, capacity: 2 });
    await book(id, { tickets: 2 });

    const res = await addSeats(id, { seats: 50 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, capacity: 52, ticketsRemaining: 50 });
  });

  it.each([{}, { seats: 0 }, { seats: -5 }, { seats: 2.5 }, { seats: '50' }, { seats: 1e300 }])(
    'rejects %p and changes nothing',
    async (body) => {
      const id = await createEvent({ capacity: 10 });
      expect((await addSeats(id, body)).status).toBe(400);
      expect(await seatsLeft(id)).toBe(10);
    },
  );

  it('is for admins only', async () => {
    const id = await createEvent();
    expect((await addSeats(id, { seats: 1 }, alice)).status).toBe(403);
    expect((await addSeats(id, { seats: 1 }, organizer)).status).toBe(403);
    expect((await request(app).post(`/api/events/${id}/add-seats`).send({ seats: 1 })).status).toBe(401);
  });

  it('refuses a missing or cancelled event', async () => {
    expect((await addSeats(UNKNOWN_ID, { seats: 1 })).status).toBe(404);
    const id = await createEvent();
    await as(admin).patch(`/api/events/${id}`, { status: 'cancelled' });
    expect((await addSeats(id, { seats: 1 })).status).toBe(409);
  });
});

describe('GET /api/bookings/me', () => {
  it('lists only the logged-in user’s bookings', async () => {
    const id = await createEvent();
    await book(id, { tickets: 2 });
    await book(id, { tickets: 1 }, bob);

    const res = await as(alice).get('/api/bookings/me');

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ userId: 'user-alice', tickets: 2, event: { id } });
  });

  it('needs a login', async () => {
    expect((await request(app).get('/api/bookings/me')).status).toBe(401);
  });
});

describe('GET /api/events', () => {
  const titles = async (query = ''): Promise<string[]> =>
    (await request(app).get(`/api/events?${query}`)).body.map((e: { title: string }) => e.title);

  it('lists upcoming events only, soonest first', async () => {
    await createEvent({ title: 'Later', date: daysFromNow(20) });
    await createEvent({ title: 'Sooner', date: daysFromNow(10) });
    const past = await createEvent({ title: 'Over' });
    updateEvent(past, { date: daysFromNow(-1) }); // the API does not accept a past date

    expect(await titles()).toEqual(['Sooner', 'Later']);
    expect(await titles(`from=${daysFromNow(-30)}`)).toEqual(['Sooner', 'Later']);
    expect((await request(app).get(`/api/events/${past}`)).status).toBe(200); // still reachable by its own address
  });
});
