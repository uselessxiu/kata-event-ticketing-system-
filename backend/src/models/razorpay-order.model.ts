import { eq } from 'drizzle-orm';
import { db } from '../db';
import { razorpayOrders } from '../db/schema';

/** A Razorpay order we created, remembered so a payment can only settle the booking it was made for. */
export interface RazorpayOrder {
  orderId: string;
  bookingId: string;
  userId: string;
  amount: number; // paise
  /** Payments we refused and refunded, so repeated notifications don't refund them again. */
  returned: string[];
}

export const resetRazorpayOrders = (): void => {
  db.delete(razorpayOrders).run();
};

/** Inserts the order, or saves changes to it. */
export const saveOrder = (order: RazorpayOrder): RazorpayOrder => {
  db.insert(razorpayOrders)
    .values(order)
    .onConflictDoUpdate({ target: razorpayOrders.orderId, set: { returned: order.returned } })
    .run();
  return order;
};

export const findOrder = (orderId: string): RazorpayOrder | undefined =>
  db.select().from(razorpayOrders).where(eq(razorpayOrders.orderId, orderId)).get();

export const findOrderByBookingId = (bookingId: string): RazorpayOrder | undefined =>
  db.select().from(razorpayOrders).where(eq(razorpayOrders.bookingId, bookingId)).get();
