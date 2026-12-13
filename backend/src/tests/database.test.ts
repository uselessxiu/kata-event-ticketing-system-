import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Loads the data layer afresh against a database file, as a newly started server would. */
const boot = (url: string) => {
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = url;
  let layer!: {
    db: typeof import('../db');
    users: typeof import('../models/user.model');
    events: typeof import('../models/event.model');
    bookings: typeof import('../models/booking.model');
    payments: typeof import('../models/payment.model');
    refunds: typeof import('../models/refund.model');
    orders: typeof import('../models/razorpay-order.model');
  };
  jest.isolateModules(() => {
    layer = {
      db: require('../db'),
      users: require('../models/user.model'),
      events: require('../models/event.model'),
      bookings: require('../models/booking.model'),
      payments: require('../models/payment.model'),
      refunds: require('../models/refund.model'),
      orders: require('../models/razorpay-order.model'),
    };
  });
  process.env.DATABASE_URL = previous;
  return layer;
};

let folder: string;
let file: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'tickets-db-'));
  file = join(folder, 'nested', 'test.db');
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const newUser = (email = 'dana@example.test') => ({
  id: randomUUID(),
  name: 'Dana',
  email,
  passwordHash: 'hash',
  role: 'customer' as const,
  createdAt: new Date(),
});
const newPayment = (bookingId: string) => ({
  bookingId,
  userId: 'u1',
  amount: 999.5,
  currency: 'INR' as const,
  method: 'upi' as const,
  status: 'succeeded' as const,
});

describe('SQLite persistence', () => {
  it('creates the database file, and its folder', () => {
    boot(file).db.closeDatabase();
    expect(existsSync(file)).toBe(true);
  });

  it('keeps everything after a restart', () => {
    const first = boot(file);
    const user = first.users.createUser(newUser());
    const event = first.events.createEvent({
      title: 'Rock Night',
      location: 'Pune',
      category: 'concert',
      date: '2030-01-01T10:00:00.000Z',
      price: 499.5,
      capacity: 10,
      status: 'published',
      createdBy: 'admin',
    });
    const booking = first.bookings.createBooking({ userId: user.id, eventId: event.id, quantity: 2, totalPrice: 999 });
    first.bookings.markBookingPaid(booking.id);
    const payment = first.payments.createPayment({ ...newPayment(booking.id), providerPaymentId: 'pay_1' });
    const refund = first.refunds.createRefund({
      paymentId: payment.id,
      bookingId: booking.id,
      userId: user.id,
      amount: 999,
      currency: 'INR',
      status: 'succeeded',
    });
    first.orders.saveOrder({ orderId: 'order_1', bookingId: booking.id, userId: user.id, amount: 99900, returned: ['p0'] });
    first.db.closeDatabase();

    const second = boot(file);
    expect(second.users.findUserByEmail('DANA@example.test')).toEqual(user);
    expect(second.events.findEventById(event.id)).toStrictEqual(event);
    expect(second.bookings.findBookingById(booking.id)).toStrictEqual({ ...booking, status: 'paid' });
    expect(second.bookings.countBookedTickets(event.id)).toBe(2);
    expect(second.payments.findPaymentByProviderId('pay_1')).toStrictEqual(payment);
    expect(second.refunds.findRefundByBookingId(booking.id)).toStrictEqual(refund);
    expect(second.orders.findOrderByBookingId(booking.id)?.returned).toEqual(['p0']);
    second.db.closeDatabase();
  });

  it('clears an optional field when asked to', () => {
    const { events, db } = boot(file);
    const event = events.createEvent({
      title: 'Rock Night',
      description: 'Loud',
      location: 'Pune',
      date: '2030-01-01T10:00:00.000Z',
      price: 0,
      capacity: 10,
      status: 'published',
      createdBy: 'admin',
    });
    expect(events.updateEvent(event.id, { description: undefined })).not.toHaveProperty('description');
    db.closeDatabase();
  });

  it('refuses a second account with the same email', () => {
    const { users, db } = boot(file);
    users.createUser(newUser());
    expect(() => users.createUser(newUser())).toThrow();
    db.closeDatabase();
  });

  it('refuses a second payment for a booking, and a second refund of a payment', () => {
    const { payments, refunds, db } = boot(file);
    const payment = payments.createPayment(newPayment('b1'));
    expect(() => payments.createPayment(newPayment('b1'))).toThrow();

    const refund = () =>
      refunds.createRefund({
        paymentId: payment.id,
        bookingId: 'b1',
        userId: 'u1',
        amount: 999.5,
        currency: 'INR',
        status: 'succeeded',
      });
    refund();
    expect(refund).toThrow();
    db.closeDatabase();
  });

  it('undoes every write in a transaction that fails', () => {
    const { db, payments } = boot(file);
    expect(() =>
      db.transaction(() => {
        payments.createPayment(newPayment('b1'));
        throw new Error('crash');
      }),
    ).toThrow('crash');
    expect(payments.findPaymentByBookingId('b1')).toBeUndefined();
    db.closeDatabase();
  });

  it('refuses a connection string for some other database', () => {
    expect(() => boot('postgresql://localhost/tickets')).toThrow(/DATABASE_URL/);
  });
});
