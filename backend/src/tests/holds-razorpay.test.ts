import { tokenFor } from './helpers/tokens';
import { as, createEvent } from './helpers/api';

const MINUTE_MS = 60 * 1000;
const START = new Date('2030-01-01T10:00:00.000Z').getTime();

// A small stand-in for Razorpay.
let payments: { id: string; order_id: string; amount: number; currency: string; status: string; method: string }[];
let down: boolean;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fakeRazorpay = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
  if (down) return json({ error: { description: 'down' } }, 500);
  const [, resource, id, action] = String(input).replace('https://api.razorpay.com/v1', '').split('/');
  if (resource === 'orders' && !id) return json({ id: `order_${JSON.parse(String(init.body)).receipt}` });
  if (resource === 'orders') return json({ items: payments.filter((p) => p.order_id === id) });
  if (action === 'refund') return json({ id: 'rfnd_1', status: 'processed' });
  return json(payments.find((p) => p.id === id));
};

let alice: ReturnType<typeof as>;
const minutesLater = (minutes: number) => jest.setSystemTime(START + minutes * MINUTE_MS);

beforeEach(() => {
  jest.useFakeTimers({
    now: START,
    doNotFake: [
      'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'setImmediate',
      'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout',
    ],
  });
  process.env.RAZORPAY_KEY_ID = 'rzp_test_unit';
  process.env.RAZORPAY_KEY_SECRET = 'unit-secret';
  jest.spyOn(global, 'fetch').mockImplementation(fakeRazorpay);
  jest.spyOn(console, 'error').mockImplementation(() => {});
  payments = [];
  down = false;
  alice = as(tokenFor('customer', undefined, 'late-alice'));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

/** A booking whose customer opened the Razorpay window; `status` is what happened there. */
const startPaying = async (status?: string) => {
  const eventId = await createEvent({ capacity: 1 });
  const { id } = (await alice.post('/api/bookings', { eventId })).body;
  const { orderId, amount } = (await alice.post('/api/payments/razorpay/order', { bookingId: id })).body;
  if (status) {
    payments.push({ id: `pay_${id}`, order_id: orderId, amount, currency: 'INR', status, method: 'upi' });
  }
  return id as string;
};
const booking = async (id: string) => (await alice.get(`/api/bookings/${id}`)).body;

describe('before an unpaid booking expires, Razorpay is asked whether it was paid', () => {
  it('records a payment the app never heard about, instead of expiring the booking', async () => {
    const id = await startPaying('captured');

    minutesLater(16);

    expect(await booking(id)).toMatchObject({ status: 'paid', paymentStatus: 'paid' });
  });

  it('expires the booking if nothing was paid', async () => {
    const id = await startPaying('failed');
    minutesLater(16);
    expect(await booking(id)).toMatchObject({ status: 'cancelled', expired: true });
  });

  it('keeps the seats if Razorpay cannot be asked, and tries again later', async () => {
    const id = await startPaying();
    down = true;
    minutesLater(16);
    expect((await booking(id)).status).toBe('confirmed');

    down = false;
    minutesLater(18);
    expect((await booking(id)).status).toBe('cancelled');
  });
});
