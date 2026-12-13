import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';

// Fixed-window limits, kept in memory: a restart clears them, and several servers would need a shared store.
const buckets = new Map<string, { count: number; resetAt: number }>();

export const resetRateLimits = (): void => buckets.clear();

interface Limit {
  name: string;
  max: number;
  windowMinutes: number;
}

/** Allows `max` requests per window, counted per logged-in user, or per address for visitors. */
export const rateLimit =
  ({ name, max, windowMinutes }: Limit) =>
  (req: Request, res: Response, next: NextFunction): void => {
    // Only for tests; production always limits.
    if (process.env.RATE_LIMITS === 'off' && process.env.NODE_ENV !== 'production') return next();

    const now = Date.now();
    for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);

    const key = `${name}:${req.user?.id ?? req.ip}`;
    const bucket = buckets.get(key) ?? { count: 0, resetAt: now + windowMinutes * 60_000 };
    if (bucket.count >= max) {
      res.set('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      return next(new AppError('Too many requests. Please wait a few minutes and try again.', 429));
    }
    bucket.count += 1;
    buckets.set(key, bucket);
    next();
  };

// Separate counters, so that e.g. booking attempts don't use up payment attempts.
const checkout = (name: string) => rateLimit({ name, max: 30, windowMinutes: 10 });

export const limits = {
  booking: checkout('booking'),
  testPayment: checkout('test-payment'),
  razorpayOrder: checkout('razorpay-order'),
  razorpayVerify: checkout('razorpay-verify'),
  forgotPassword: rateLimit({ name: 'forgot-password', max: 5, windowMinutes: 15 }),
  resendVerification: rateLimit({ name: 'resend-verification', max: 5, windowMinutes: 15 }),
  signUp: rateLimit({ name: 'sign-up', max: 10, windowMinutes: 60 }),
  passwordChange: rateLimit({ name: 'profile', max: 20, windowMinutes: 15 }),
  emailLink: rateLimit({ name: 'email-link', max: 30, windowMinutes: 15 }),
};
