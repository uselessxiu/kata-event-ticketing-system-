import { resetRateLimits } from '../middleware/rate-limit.middleware';
import { tokenFor } from './helpers/tokens';
import { anonymous, as, captureMail, createEvent } from './helpers/api';

const NOWHERE = '11111111-1111-4111-8111-111111111111';

beforeEach(() => {
  delete process.env.RATE_LIMITS;
  resetRateLimits();
  captureMail();
});
afterEach(() => jest.restoreAllMocks());

const times = async (n: number, send: () => PromiseLike<{ status: number }>) => {
  const statuses: number[] = [];
  for (let i = 0; i < n; i++) statuses.push((await send()).status);
  return statuses;
};

describe.each([
  ['booking', '/api/bookings', { eventId: NOWHERE }],
  ['test payment', '/api/payments', { bookingId: NOWHERE, method: 'card', token: 'tok_visa' }],
  ['Razorpay order', '/api/payments/razorpay/order', { bookingId: NOWHERE }],
  ['payment check', '/api/payments/razorpay/verify', { bookingId: NOWHERE }],
])('%s requests', (_name, path, body) => {
  it('are limited to 30 in 10 minutes per customer', async () => {
    const alice = as(tokenFor('customer', undefined, 'rate-alice'));
    expect(await times(30, () => alice.post(path, body))).not.toContain(429);

    const blocked = await alice.post(path, body);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    // Someone else is not affected.
    expect((await as(tokenFor('customer', undefined, 'rate-bob')).post(path, body)).status).not.toBe(429);
  });
});

describe('emails and sign-ups', () => {
  it('allows 5 password reset requests, then 429', async () => {
    const send = () => anonymous('/api/auth/forgot-password', { email: 'x@example.test' });
    expect(await times(6, send)).toEqual([200, 200, 200, 200, 200, 429]);
  });

  it('allows 10 sign-ups from one address, then 429', async () => {
    let n = 0;
    const send = () =>
      anonymous('/api/auth/register', { name: 'N', email: `signup${++n}@example.test`, password: 'Password123!' });
    expect(await times(11, send)).toEqual([...Array(10).fill(201), 429]);
  });
});

describe('the seats one person can hold without paying', () => {
  it('is 10 tickets', async () => {
    const eventId = await createEvent();
    const alice = as(tokenFor('customer', undefined, 'holder'));

    expect((await alice.post('/api/bookings', { eventId, quantity: 8 })).status).toBe(201);
    const over = await alice.post('/api/bookings', { eventId, quantity: 3 });
    expect(over.status).toBe(409);
    expect(over.body.message).toMatch(/unpaid/i);
    expect((await alice.post('/api/bookings', { eventId, quantity: 2 })).status).toBe(201);
  });

  it('does not count free or paid tickets', async () => {
    const alice = as(tokenFor('customer', undefined, 'payer'));
    const free = await createEvent({ price: 0 });
    const paid = await createEvent();
    await alice.post('/api/bookings', { eventId: free, quantity: 10 });
    const first = await alice.post('/api/bookings', { eventId: paid, quantity: 10 });
    await alice.post('/api/payments', { bookingId: first.body.id, method: 'card', token: 'tok_visa' });

    expect((await alice.post('/api/bookings', { eventId: paid, quantity: 10 })).status).toBe(201);
  });
});
