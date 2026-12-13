import request from 'supertest';
import app from '../app';
import { resetBookings } from '../models/booking.model';
import { resetEvents } from '../models/event.model';
import { resetPayments } from '../models/payment.model';
import { resetRefunds } from '../models/refund.model';
import { view } from './helpers/api';
import { bearer, tokenFor } from './helpers/tokens';

const MINUTE_MS = 60 * 1000;
const START = new Date('2030-01-01T10:00:00.000Z').getTime();

const as = (token: string) => ({
  get: (path: string) => request(app).get(path).set('Authorization', bearer(token)),
  post: (path: string, body: object = {}) => request(app).post(path).set('Authorization', bearer(token)).send(body),
});

// Tokens are made after the clock is set, so they are valid at the pretend time.
let admin: string;
let alice: string;
let bob: string;

const minutesLater = (minutes: number) => jest.setSystemTime(START + minutes * MINUTE_MS);

const createEvent = async (overrides: object = {}): Promise<string> =>
  (
    await as(admin).post('/api/events', {
      title: 'Small Gig',
      location: 'Mumbai',
      category: 'concert',
      date: new Date(START + 30 * 24 * 60 * MINUTE_MS).toISOString(),
      price: 250,
      capacity: 2,
      ...overrides,
    })
  ).body.id;
const book = (token: string, eventId: string, quantity = 2) =>
  as(token).post('/api/bookings', { eventId, quantity });
const pay = (bookingId: string) =>
  as(alice).post('/api/payments', { bookingId, method: 'card', token: 'tok_visa' });
const details = async (bookingId: string) => (await as(alice).get(`/api/bookings/${bookingId}`)).body;
const seatsLeft = async (eventId: string) => (await view(`/api/events/${eventId}`)).body.ticketsRemaining;

beforeEach(() => {
  // Only the clock is faked; real timers keep HTTP requests working.
  jest.useFakeTimers({
    now: START,
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
  admin = tokenFor('admin');
  alice = tokenFor('customer', undefined, 'user-alice');
  bob = tokenFor('customer', undefined, 'user-bob');
  resetEvents();
  resetBookings();
  resetPayments();
  resetRefunds();
});
afterEach(() => jest.useRealTimers());

describe('unpaid bookings', () => {
  it('say when they must be paid by: 15 minutes after booking', async () => {
    const { body } = await book(alice, await createEvent());
    expect((await details(body.id)).payBy).toBe(new Date(START + 15 * MINUTE_MS).toISOString());
  });

  it('hold their seats until then', async () => {
    const eventId = await createEvent();
    const { body } = await book(alice, eventId);

    minutesLater(14);

    expect(await seatsLeft(eventId)).toBe(0);
    expect((await book(bob, eventId)).status).toBe(409);
    expect((await pay(body.id)).status).toBe(201);
  });

  it('release their seats afterwards, so someone else can book them', async () => {
    const eventId = await createEvent();
    await book(alice, eventId);

    minutesLater(16);

    expect(await seatsLeft(eventId)).toBe(2);
    expect((await book(bob, eventId)).status).toBe(201);
  });

  it('are shown as expired and can no longer be paid', async () => {
    const { body } = await book(alice, await createEvent());

    minutesLater(16);

    expect(await details(body.id)).toMatchObject({ status: 'cancelled', expired: true, canCancel: false });
    expect((await details(body.id)).payBy).toBeUndefined();
    expect((await pay(body.id)).status).toBe(409);
  });
});

describe('bookings that are not waiting for payment', () => {
  it('never expire once paid', async () => {
    const eventId = await createEvent();
    const { body } = await book(alice, eventId);
    await pay(body.id);

    minutesLater(50);

    expect(await details(body.id)).toMatchObject({ status: 'paid' });
    expect(await seatsLeft(eventId)).toBe(0);
  });

  it('never expire when free', async () => {
    const eventId = await createEvent({ price: 0 });
    await book(alice, eventId);

    minutesLater(50);

    expect(await seatsLeft(eventId)).toBe(0);
  });

  it('are not marked expired when the customer cancels them', async () => {
    const { body } = await book(alice, await createEvent());
    await as(alice).post(`/api/bookings/${body.id}/cancel`);

    expect((await details(body.id)).expired).toBeUndefined();
  });
});
