import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';

// Slows down password guessing. Only failed logins count against the limits.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_ACCOUNT = 5; // wrong passwords for one email from one address
const MAX_PER_ADDRESS = 20; // and across all emails, against trying one password on many accounts

interface Bucket {
  count: number;
  resetAt: number;
}

// In memory: a restart clears it, and several server instances would need a shared store.
const buckets = new Map<string, Bucket>();

export const resetLoginLimiter = (): void => buckets.clear();

export const limitLogins = (req: Request, res: Response, next: NextFunction): void => {
  const now = Date.now();
  for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);

  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const accountKey = `account:${req.ip}:${email}`;
  const addressKey = `address:${req.ip}`;
  const limits: [string, number][] = [
    [accountKey, MAX_PER_ACCOUNT],
    [addressKey, MAX_PER_ADDRESS],
  ];

  const full = limits.find(([key, max]) => (buckets.get(key)?.count ?? 0) >= max);
  if (full) {
    const seconds = Math.ceil((buckets.get(full[0])!.resetAt - now) / 1000);
    const minutes = Math.ceil(seconds / 60);
    res.set('Retry-After', String(seconds));
    return next(new AppError(`Too many login attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`, 429));
  }

  // Counted before the password is checked, so attempts sent all at once can't slip through together.
  const [account, address] = limits.map(([key]) => {
    const bucket = buckets.get(key) ?? { count: 0, resetAt: now + WINDOW_MS };
    bucket.count += 1;
    buckets.set(key, bucket);
    return bucket;
  });

  res.on('finish', () => {
    if (res.statusCode === 401) return; // a wrong password stays counted
    address.count -= 1;
    if (res.statusCode === 200) buckets.delete(accountKey); // they got in: forget their typos
    else account.count -= 1;
  });
  next();
};
