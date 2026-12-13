import { razorpayConfig } from '../config/razorpay';
import { transaction } from '../db';
import { AppError } from '../errors/AppError';
import { findBookingById, markBookingPaid } from '../models/booking.model';
import * as paymentModel from '../models/payment.model';
import { Payment, PaymentMethod } from '../models/payment.model';
import * as orderModel from '../models/razorpay-order.model';
import { RazorpayOrder } from '../models/razorpay-order.model';
import { tryLock, unlock } from './booking-lock';
import { getUserBooking } from './bookings.service';
import { assertPayable } from './payments.service';
import * as notifications from './notifications.service';
import * as razorpay from './razorpay';

const toPaise = (rupees: number): number => Math.round(rupees * 100);

const METHODS: readonly PaymentMethod[] = ['card', 'wallet', 'upi', 'netbanking'];
const toMethod = (method: string): PaymentMethod =>
  METHODS.includes(method as PaymentMethod) ? (method as PaymentMethod) : 'other';

/** The details Razorpay Checkout needs. The amount always comes from the booking. */
export const startCheckout = async (bookingId: string, userId: string) => {
  const booking = getUserBooking(bookingId, userId);
  assertPayable(booking);

  if (!tryLock(bookingId)) throw new AppError('Another operation on this booking is in progress', 409);
  try {
    const amount = toPaise(booking.totalPrice);
    let order = orderModel.findOrderByBookingId(bookingId);
    if (!order) {
      const created = await razorpay.createOrder(amount, bookingId);
      order = orderModel.saveOrder({ orderId: created.id, bookingId, userId, amount, returned: [] });
    }
    return { keyId: razorpayConfig().keyId, orderId: order.orderId, amount: order.amount, currency: 'INR' };
  } finally {
    unlock(bookingId);
  }
};

/**
 * Turns a Razorpay payment into a paid booking. Safe to call repeatedly, since both the browser and
 * the webhook report the same payment. Money that can no longer buy tickets is sent straight back.
 */
const settle = async (order: RazorpayOrder, providerPaymentId: string): Promise<Payment> => {
  if (!tryLock(order.bookingId)) throw new AppError('Another operation on this booking is in progress', 409);

  try {
    const existing = paymentModel.findPaymentByProviderId(providerPaymentId);
    if (existing) return existing;

    const rejected = new AppError('This booking can no longer be paid for. Your money has been refunded.', 409);
    if (order.returned.includes(providerPaymentId)) throw rejected;

    // Ask Razorpay what really happened rather than trusting what the browser or webhook says.
    let remote = await razorpay.fetchPayment(providerPaymentId);
    if (remote.order_id !== order.orderId || remote.amount !== order.amount || remote.currency !== 'INR') {
      throw new AppError('Payment does not match this booking', 402);
    }
    if (remote.status === 'authorized') remote = await razorpay.capturePayment(providerPaymentId, order.amount);
    if (remote.status !== 'captured') throw new AppError('Payment was not completed', 402);

    const booking = findBookingById(order.bookingId)!;
    try {
      assertPayable(booking);
    } catch {
      // Cancelled, already paid or too late while the customer was paying.
      await razorpay.refundPayment(providerPaymentId, order.amount);
      order.returned.push(providerPaymentId);
      orderModel.saveOrder(order);
      throw rejected;
    }

    // Recorded together: never a payment without a paid booking.
    const payment = transaction(() => {
      const payment = paymentModel.createPayment({
        bookingId: booking.id,
        userId: order.userId,
        amount: order.amount / 100,
        currency: 'INR',
        method: toMethod(remote.method),
        providerPaymentId,
        status: 'succeeded',
      });
      markBookingPaid(booking.id);
      return payment;
    });
    notifications.bookingConfirmed(findBookingById(booking.id)!);
    return payment;
  } finally {
    unlock(order.bookingId);
  }
};

export const confirmCheckout = async (input: {
  userId: string;
  bookingId: string;
  orderId: string;
  paymentId: string;
  signature: string;
}): Promise<Payment> => {
  getUserBooking(input.bookingId, input.userId); // 404 unless it is theirs
  const order = orderModel.findOrder(input.orderId);
  if (
    !order ||
    order.bookingId !== input.bookingId ||
    !razorpay.isValidCheckoutSignature(input.orderId, input.paymentId, input.signature)
  ) {
    throw new AppError('Payment could not be verified', 400);
  }
  return settle(order, input.paymentId);
};

/** Razorpay's own notification, which arrives even if the customer closed the page after paying. */
export const handleCapturedPayment = async (orderId: string, paymentId: string): Promise<void> => {
  const order = orderModel.findOrder(orderId);
  if (!order) return; // not one of ours (or lost in a restart)

  try {
    await settle(order, paymentId);
  } catch (err) {
    // A refunded late payment is dealt with. Anything else is reported so Razorpay retries.
    if (!orderModel.findOrder(orderId)!.returned.includes(paymentId)) throw err;
  }
};

/**
 * Records a payment that was made for this booking but never reported to us (the customer closed the
 * page and no webhook arrived). Returns whether money had been paid. Throws if Razorpay can't say.
 */
export const recoverPayment = async (bookingId: string): Promise<boolean> => {
  const order = orderModel.findOrderByBookingId(bookingId);
  if (!order) return false; // never got as far as paying

  const { items } = await razorpay.fetchOrderPayments(order.orderId);
  const paid = items.find((p) => (p.status === 'captured' || p.status === 'authorized') && !order.returned.includes(p.id));
  if (!paid) return false;

  await settle(order, paid.id);
  return true;
};
