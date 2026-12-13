/** A Razorpay order we created, remembered so a payment can only settle the booking it was made for. */
export interface RazorpayOrder {
  orderId: string;
  bookingId: string;
  userId: string;
  amount: number; // paise
  /** Payments we refused and refunded, so repeated notifications don't refund them again. */
  returned: string[];
}

// In-memory until the data layer is added.
const orders = new Map<string, RazorpayOrder>();

export const resetRazorpayOrders = (): void => {
  orders.clear();
};

export const saveOrder = (order: RazorpayOrder): RazorpayOrder => {
  orders.set(order.orderId, order);
  return order;
};

export const findOrder = (orderId: string): RazorpayOrder | undefined => orders.get(orderId);

export const findOrderByBookingId = (bookingId: string): RazorpayOrder | undefined =>
  [...orders.values()].find((o) => o.bookingId === bookingId);
