/**
 * Short-lived per-booking lock for operations that await the payment gateway (paying, refunding).
 * Without it, two simultaneous requests could both pass a status check before either finishes,
 * e.g. charging twice, refunding twice, or paying for a booking that is being cancelled.
 *
 * `tryLock` is synchronous, so check-then-lock can never be interleaved by another request.
 * In-process only: with several server instances this must become a database lock.
 */
const locked = new Set<string>();

export const tryLock = (bookingId: string): boolean => {
  if (locked.has(bookingId)) return false;
  locked.add(bookingId);
  return true;
};

export const unlock = (bookingId: string): void => {
  locked.delete(bookingId);
};
