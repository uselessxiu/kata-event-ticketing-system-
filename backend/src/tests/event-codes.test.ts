import request from 'supertest';
import app from '../app';
import { resetBookings } from '../models/booking.model';
import { resetEvents } from '../models/event.model';
import { as, createEvent } from './helpers/api';
import { tokenFor } from './helpers/tokens';

const admin = tokenFor('admin');

const body = (overrides: object = {}) => ({
  title: 'Rock Night',
  location: 'Pune',
  date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  price: 250,
  capacity: 50,
  ...overrides,
});
const create = (overrides: object = {}) => as(admin).post('/api/events', body(overrides));
const stored = async (id: string) => (await request(app).get(`/api/events/${id}`)).body;

beforeEach(() => {
  resetEvents();
  resetBookings();
});

describe('event codes', () => {
  it('are saved in capitals and shown with the event', async () => {
    const res = await create({ code: ' rock-2030 ' });

    expect(res.status).toBe(201);
    expect(res.body.code).toBe('ROCK-2030');
    expect((await stored(res.body.id)).code).toBe('ROCK-2030');
    expect((await request(app).get('/api/events')).body[0].code).toBe('ROCK-2030');
  });

  it('are made up from the event number when none is given', async () => {
    const res = await create();
    expect(res.body.code).toBe(`EVT-${res.body.eventNumber}`);
  });

  it.each(['ROCK-2030', 'rock-2030'])('cannot be shared: adding %s again is rejected', async (code) => {
    await create({ code: 'ROCK-2030' });
    const res = await create({ code, title: 'Another' });

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Event code ROCK-2030 is already used by another event');
    expect((await request(app).get('/api/events')).body).toHaveLength(1);
  });

  it.each(['put', 'patch'] as const)('cannot be shared: changing to a used one with %s is rejected', async (method) => {
    await create({ code: 'FIRST' });
    const second = (await create({ code: 'SECOND' })).body.id;

    const res = await as(admin)[method](`/api/events/${second}`, { code: 'first', title: 'Changed' });

    expect(res.status).toBe(409);
    expect(await stored(second)).toMatchObject({ code: 'SECOND', title: 'Rock Night' });
  });

  it('can be changed to a free one, and an event may keep its own', async () => {
    const id = (await create({ code: 'FIRST' })).body.id;

    expect((await as(admin).put(`/api/events/${id}`, { code: 'FIRST', price: 300 })).status).toBe(200);
    expect((await as(admin).put(`/api/events/${id}`, { code: 'NEW-1' })).body.code).toBe('NEW-1');
    expect((await create({ code: 'FIRST' })).status).toBe(201); // free again
  });

  it('do not clash when someone has taken the code that would be made up', async () => {
    const first = (await create()).body;
    const taken = `EVT-${first.eventNumber + 2}`;
    await create({ code: taken });

    const res = await create();

    expect(res.status).toBe(201);
    expect(res.body.code).toBe(`${taken}-2`);
  });

  it.each(['', '   ', 'has space', 'x'.repeat(31), 7, null])('reject %p', async (code) => {
    expect((await create({ code })).status).toBe(400);
    const id = await createEvent();
    expect((await as(admin).put(`/api/events/${id}`, { code })).status).toBe(400);
  });
});
