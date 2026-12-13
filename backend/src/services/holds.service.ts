import { env } from '../config/env';
import { razorpayEnabled } from '../config/razorpay';
import * as bookingModel from '../models/booking.model';
import { tryLock, unlock } from './booking-lock';
import { recoverPayment } from './razorpay-payments.service';

const RETRY_AFTER_MS = 60_000;
// Bookings Razorpay couldn't be asked about, so that not every request waits on it again.
const retryAt = new Map<string, number>();

const expire = (id: string): void => {
  // A booking with a payment or cancellation in progress is left for next time.
  if (!tryLock(id)) return;
  if (bookingModel.findBookingById(id)?.status === 'confirmed') bookingModel.markBookingExpired(id);
  unlock(id);
};

/**
 * Cancels unpaid bookings whose time is up, freeing their seats. Run before each API request rather
 * than on a timer. Razorpay is asked first, so money already taken is never thrown away.
 */
export const releaseExpiredHolds = async (): Promise<void> => {
  const cutoff = new Date(Date.now() - env.bookingHoldMinutes * 60_000).toISOString();

  for (const { id } of bookingModel.listUnpaidBookingsMadeBy(cutoff)) {
    if ((retryAt.get(id) ?? 0) > Date.now()) continue;
    try {
      if (razorpayEnabled() && (await recoverPayment(id))) continue;
      retryAt.delete(id);
      expire(id);
    } catch (err) {
      retryAt.set(id, Date.now() + RETRY_AFTER_MS);
      console.error(`Could not check the payment for booking ${id}, so its seats are still held`, err);
    }
  }
};
