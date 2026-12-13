import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { BookingStatus } from '../models/booking.model';
import type { EventStatus } from '../models/event.model';
import type { PaymentMethod, PaymentStatus } from '../models/payment.model';
import type { RefundStatus } from '../models/refund.model';
import type { UserRole } from '../models/user.model';

// After changing this file, run `npm run db:generate` and commit the new migration in drizzle/.
// Times are ISO 8601 text. Money is in rupees, except Razorpay orders, which are in paise.

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(), // stored lowercase
  passwordHash: text('password_hash').notNull(),
  role: text('role').$type<UserRole>().notNull(),
  createdAt: text('created_at').notNull(),
});

export const events = sqliteTable('events', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description'),
  category: text('category'),
  location: text('location').notNull(),
  date: text('date').notNull(),
  price: real('price').notNull(),
  capacity: integer('capacity').notNull(),
  status: text('status').$type<EventStatus>().notNull(),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

export const bookings = sqliteTable(
  'bookings',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id').notNull(),
    userId: text('user_id').notNull(),
    quantity: integer('quantity').notNull(),
    totalPrice: real('total_price').notNull(),
    status: text('status').$type<BookingStatus>().notNull(),
    createdAt: text('created_at').notNull(),
    cancelledAt: text('cancelled_at'),
    expired: integer('expired', { mode: 'boolean' }), // cancelled because it was not paid in time
  },
  (table) => [index('bookings_event_idx').on(table.eventId), index('bookings_user_idx').on(table.userId)],
);

export const payments = sqliteTable(
  'payments',
  {
    id: text('id').primaryKey(),
    bookingId: text('booking_id').notNull().unique(), // a booking is paid at most once
    userId: text('user_id').notNull(),
    amount: real('amount').notNull(),
    currency: text('currency').$type<'INR'>().notNull(),
    providerPaymentId: text('provider_payment_id').unique(),
    method: text('method').$type<PaymentMethod>().notNull(),
    status: text('status').$type<PaymentStatus>().notNull(),
    createdAt: text('created_at').notNull(),
    refundedAt: text('refunded_at'),
  },
  (table) => [index('payments_user_idx').on(table.userId)],
);

export const refunds = sqliteTable(
  'refunds',
  {
    id: text('id').primaryKey(),
    paymentId: text('payment_id').notNull().unique(), // a payment is refunded at most once
    bookingId: text('booking_id').notNull(),
    userId: text('user_id').notNull(),
    amount: real('amount').notNull(),
    currency: text('currency').$type<'INR'>().notNull(),
    reason: text('reason'),
    status: text('status').$type<RefundStatus>().notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('refunds_booking_idx').on(table.bookingId), index('refunds_user_idx').on(table.userId)],
);

export const razorpayOrders = sqliteTable('razorpay_orders', {
  orderId: text('order_id').primaryKey(),
  bookingId: text('booking_id').notNull().unique(),
  userId: text('user_id').notNull(),
  amount: integer('amount').notNull(),
  returned: text('returned', { mode: 'json' }).$type<string[]>().notNull(),
});
