import { createHmac } from 'node:crypto';
import request from 'supertest';
import app from '../app';
import { resetBookings } from '../models/booking.model';
import { resetEvents, updateEvent } from '../models/event.model';
import { resetPayments } from '../models/payment.model';
import { resetRazorpayOrders } from '../models/razorpay-order.model';
import { resetRefunds } from '../models/refund.model';
import * as notifications from '../services/notifications.service';
import { bearer, tokenFor } from './helpers/tokens';

// No test talks to Razorpay: `fetch` is replaced by the small fake below.
const KEY_ID = 'rzp_test_unit';
const KEY_SECRET = 'unit-test-key-secret';
const WEBHOOK_SECRET = 'unit-test-webhook-secret';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString();
const admin = tokenFor('admin');
const alice = tokenFor('customer', undefined, 'user-alice');
const bob = tokenFor('customer', undefined, 'user-bob');

interface Call {
  path: string;
  method: string;
  auth: string;
  body: Record<string, unknown>;
}
let calls: Call[];
let remote: Record<string, { order_id: string; amount: number; currency: string; status: string; method: string }>;
let failing: boolean;
let orderCounter = 0;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const fakeRazorpay = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
  const path = String(input).replace('https://api.razorpay.com/v1', '');
  const body = init.body ? JSON.parse(String(init.body)) : {};
  const auth = (init.headers as Record<string, string>).Authorization;
  calls.push({ path, method: init.method ?? 'GET', auth, body });
  if (failing) return json({ error: { description: 'down' } }, 500);

  if (path === '/orders') return json({ id: `order_${++orderCounter}`, amount: body.amount, currency: body.currency });
  const [, , paymentId, action] = path.split('/');
  if (action === 'refund') return json({ id: 'rfnd_1', status: 'processed' });
  if (action === 'capture') remote[paymentId].status = 'captured';
  return json({ id: paymentId, ...remote[paymentId] });
};

const sign = (secret: string, text: string) => createHmac('sha256', secret).update(text).digest('hex');
const as = (token: string) => ({
  get: (path: string) => request(app).get(path).set('Authorization', bearer(token)),
  post: (path: string, body: object = {}) => request(app).post(path).set('Authorization', bearer(token)).send(body),
  patch: (path: string, body: object) => request(app).patch(path).set('Authorization', bearer(token)).send(body),
});

const createBooking = async (quantity = 2): Promise<{ id: string; eventId: string }> => {
  const event = await as(admin).post('/api/events', {
    title: 'Rock Night',
    location: 'Pune',
    category: 'concert',
    date: daysFromNow(30),
    price: 499.5,
    capacity: 10,
  });
  return (await as(alice).post('/api/bookings', { eventId: event.body.id, quantity })).body;
};
const createOrder = (bookingId: string, token = alice) => as(token).post('/api/payments/razorpay/order', { bookingId });

/** What Razorpay Checkout hands back to the browser after the customer pays. */
const checkout = async (bookingId: string, paymentId = 'pay_1', status = 'captured') => {
  const { body: order } = await createOrder(bookingId);
  remote[paymentId] = { order_id: order.orderId, amount: order.amount, currency: 'INR', status, method: 'upi' };
  return {
    bookingId,
    razorpay_order_id: order.orderId as string,
    razorpay_payment_id: paymentId,
    razorpay_signature: sign(KEY_SECRET, `${order.orderId}|${paymentId}`),
  };
};
const verify = (body: object) => as(alice).post('/api/payments/razorpay/verify', body);

const webhook = (orderId: string, paymentId: string, secret = WEBHOOK_SECRET, event = 'payment.captured') => {
  const raw = JSON.stringify({ event, payload: { payment: { entity: { id: paymentId, order_id: orderId } } } });
  return request(app)
    .post('/api/payments/razorpay/webhook')
    .set('Content-Type', 'application/json')
    .set('X-Razorpay-Signature', sign(secret, raw))
    .send(raw);
};

const bookingStatus = async (id: string) => (await as(alice).get(`/api/bookings/${id}`)).body.status;
const refundCalls = () => calls.filter((c) => c.path.endsWith('/refund'));

beforeEach(() => {
  resetEvents();
  resetBookings();
  resetPayments();
  resetRefunds();
  resetRazorpayOrders();
  calls = [];
  remote = {};
  failing = false;
  process.env.RAZORPAY_KEY_ID = KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = KEY_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
  jest.spyOn(globalThis, 'fetch').mockImplementation(fakeRazorpay);
});
afterEach(() => {
  jest.restoreAllMocks();
  process.env.RAZORPAY_KEY_ID = '';
  process.env.RAZORPAY_KEY_SECRET = '';
  process.env.RAZORPAY_WEBHOOK_SECRET = '';
});

describe('GET /api/payments/config', () => {
  it('says which provider is active without revealing any secret', async () => {
    const res = await as(alice).get('/api/payments/config');
    expect(res.body).toEqual({ provider: 'razorpay' });
  });

  it('reports the test provider when there are no keys', async () => {
    process.env.RAZORPAY_KEY_ID = '';
    expect((await as(alice).get('/api/payments/config')).body).toEqual({ provider: 'test' });
  });
});

describe('the fake test payment', () => {
  const fakePay = (bookingId: string) => as(alice).post('/api/payments', { bookingId, method: 'card', token: 'tok_visa' });

  it('is refused once Razorpay is configured', async () => {
    const booking = await createBooking();
    expect((await fakePay(booking.id)).status).toBe(409);
    expect(await bookingStatus(booking.id)).toBe('confirmed');
  });

  it('is refused in production even without keys', async () => {
    const booking = await createBooking();
    process.env.RAZORPAY_KEY_ID = '';
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const res = await fakePay(booking.id);
    process.env.NODE_ENV = previous;
    expect(res.status).toBe(503);
  });
});

describe('POST /api/payments/razorpay/order', () => {
  it('requires authentication', async () => {
    expect((await request(app).post('/api/payments/razorpay/order').send({})).status).toBe(401);
  });

  it('creates an order for the booking total in paise', async () => {
    const booking = await createBooking(2);

    const res = await createOrder(booking.id);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ keyId: KEY_ID, orderId: expect.stringMatching(/^order_/), amount: 99900, currency: 'INR' });
    expect(calls[0]).toMatchObject({ path: '/orders', method: 'POST', body: { amount: 99900, currency: 'INR' } });
    expect(calls[0].auth).toBe(`Basic ${Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString('base64')}`);
    expect(JSON.stringify(res.body)).not.toContain(KEY_SECRET);
  });

  it('reuses the order when asked again, so one booking is not charged twice', async () => {
    const booking = await createBooking();
    const first = await createOrder(booking.id);
    const second = await createOrder(booking.id);
    expect(second.body.orderId).toBe(first.body.orderId);
    expect(calls).toHaveLength(1);
  });

  it('returns 400 for a bad booking id and 404 for someone else\'s booking', async () => {
    const booking = await createBooking();
    expect((await createOrder('nope')).status).toBe(400);
    expect((await createOrder(booking.id, bob)).status).toBe(404);
  });

  it('returns 409 for a cancelled booking or a started event', async () => {
    const cancelled = await createBooking();
    await as(alice).post(`/api/bookings/${cancelled.id}/cancel`);
    expect((await createOrder(cancelled.id)).status).toBe(409);

    const started = await createBooking();
    updateEvent(started.eventId, { date: daysFromNow(-1) });
    expect((await createOrder(started.id)).status).toBe(409);
  });

  it('returns 503 without keys and 502 when Razorpay fails', async () => {
    const booking = await createBooking();
    failing = true;
    expect((await createOrder(booking.id)).status).toBe(502);
    process.env.RAZORPAY_KEY_SECRET = '';
    expect((await createOrder(booking.id)).status).toBe(503);
  });
});

describe('POST /api/payments/razorpay/verify', () => {
  it('confirms the booking by email once, though the browser and the webhook both report it', async () => {
    const confirmed = jest.spyOn(notifications, 'bookingConfirmed');
    const booking = await createBooking();
    const paid = await checkout(booking.id);

    await verify(paid);
    await webhook(paid.razorpay_order_id, paid.razorpay_payment_id);
    await verify(paid);

    expect(confirmed).toHaveBeenCalledTimes(1);
  });

  it('records the payment and marks the booking paid', async () => {
    const booking = await createBooking();

    const res = await verify(await checkout(booking.id));

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      bookingId: booking.id,
      amount: 999,
      currency: 'INR',
      method: 'upi',
      providerPaymentId: 'pay_1',
    });
    expect(await bookingStatus(booking.id)).toBe('paid');
  });

  it('captures a payment that is only authorised', async () => {
    const booking = await createBooking();
    expect((await verify(await checkout(booking.id, 'pay_1', 'authorized'))).status).toBe(201);
    expect(calls.some((c) => c.path === '/payments/pay_1/capture')).toBe(true);
  });

  it('rejects a forged signature', async () => {
    const booking = await createBooking();
    const body = { ...(await checkout(booking.id)), razorpay_signature: sign('wrong', 'x') };
    expect((await verify(body)).status).toBe(400);
    expect(await bookingStatus(booking.id)).toBe('confirmed');
  });

  it('rejects a genuine payment presented for a different booking', async () => {
    const cheap = await createBooking(1);
    const dear = await createBooking(5);
    const body = await checkout(cheap.id);
    expect((await verify({ ...body, bookingId: dear.id })).status).toBe(400);
    expect(await bookingStatus(dear.id)).toBe('confirmed');
  });

  it('returns 402 for a failed payment or a wrong amount', async () => {
    const booking = await createBooking();
    const body = await checkout(booking.id, 'pay_1', 'failed');
    expect((await verify(body)).status).toBe(402);

    remote.pay_1 = { ...remote.pay_1, status: 'captured', amount: 100 };
    expect((await verify(body)).status).toBe(402);
    expect(await bookingStatus(booking.id)).toBe('confirmed');
  });

  it('records a repeated confirmation only once', async () => {
    const booking = await createBooking();
    const body = await checkout(booking.id);
    const first = await verify(body);
    const again = await verify(body);
    expect(again.body.id).toBe(first.body.id);
    expect((await as(alice).get('/api/payments')).body).toHaveLength(1);
  });

  it('refunds at once if the booking was cancelled while the customer was paying', async () => {
    const booking = await createBooking();
    const body = await checkout(booking.id);
    await as(alice).post(`/api/bookings/${booking.id}/cancel`);

    const res = await verify(body);

    expect(res.status).toBe(409);
    expect(refundCalls()).toHaveLength(1);
    expect(refundCalls()[0]).toMatchObject({ path: '/payments/pay_1/refund', body: { amount: 99900 } });
  });
});

describe('POST /api/payments/razorpay/webhook', () => {
  it('marks the booking paid even if the browser never came back', async () => {
    const booking = await createBooking();
    const body = await checkout(booking.id);

    const res = await webhook(body.razorpay_order_id, 'pay_1');

    expect(res.status).toBe(200);
    expect(await bookingStatus(booking.id)).toBe('paid');
  });

  it('rejects a wrong signature', async () => {
    const booking = await createBooking();
    const body = await checkout(booking.id);
    expect((await webhook(body.razorpay_order_id, 'pay_1', 'wrong')).status).toBe(400);
    expect(await bookingStatus(booking.id)).toBe('confirmed');
  });

  it('does not record a second payment after the browser already confirmed', async () => {
    const booking = await createBooking();
    const body = await checkout(booking.id);
    await verify(body);
    expect((await webhook(body.razorpay_order_id, 'pay_1')).status).toBe(200);
    expect((await as(alice).get('/api/payments')).body).toHaveLength(1);
  });

  it('refunds a late payment only once, however often it is delivered', async () => {
    const booking = await createBooking();
    const body = await checkout(booking.id);
    await as(alice).post(`/api/bookings/${booking.id}/cancel`);

    expect((await webhook(body.razorpay_order_id, 'pay_1')).status).toBe(200);
    expect((await webhook(body.razorpay_order_id, 'pay_1')).status).toBe(200);
    expect(refundCalls()).toHaveLength(1);
  });

  it('ignores events it does not care about', async () => {
    expect((await webhook('order_x', 'pay_x', WEBHOOK_SECRET, 'payment.failed')).status).toBe(200);
    expect(calls).toHaveLength(0);
  });
});

describe('refunding a Razorpay payment', () => {
  const paidBooking = async () => {
    const booking = await createBooking();
    await verify(await checkout(booking.id));
    return booking;
  };

  it('returns the money through Razorpay when the customer cancels', async () => {
    const booking = await paidBooking();
    expect((await as(alice).post(`/api/bookings/${booking.id}/cancel`)).status).toBe(200);
    expect(refundCalls()).toHaveLength(1);
  });

  it('returns it for an admin refund too', async () => {
    const booking = await paidBooking();
    expect((await as(admin).post('/api/refunds', { bookingId: booking.id })).status).toBe(201);
    expect(refundCalls()).toHaveLength(1);
  });

  it('keeps the booking paid if Razorpay rejects the refund', async () => {
    const booking = await paidBooking();
    failing = true;
    expect((await as(alice).post(`/api/bookings/${booking.id}/cancel`)).status).toBe(502);
    expect(await bookingStatus(booking.id)).toBe('paid');
  });
});
