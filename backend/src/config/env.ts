import dotenv from 'dotenv';

dotenv.config();

const parsePort = (value: string | undefined): number => {
  const port = Number(value ?? 3000);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT: "${value}"`);
  }
  return port;
};

const nodeEnv = process.env.NODE_ENV ?? 'development';

const MIN_SECRET_LENGTH = 32;

const resolveJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  // A short or placeholder secret can be guessed, and then anyone can sign themselves in as admin.
  if (nodeEnv === 'production' && (!secret || secret === 'change-me' || secret.length < MIN_SECRET_LENGTH)) {
    throw new Error(`JWT_SECRET must be a random value of at least ${MIN_SECRET_LENGTH} characters in production`);
  }
  return secret || 'dev-only-insecure-secret';
};

/** Where the SQLite file lives. Accepts a path, "file:path" or ":memory:". */
const resolveDatabaseFile = (): string => {
  const value = process.env.DATABASE_URL || 'data/event-ticketing.db';
  if (/^[a-z]{2,}:\/\//i.test(value)) {
    throw new Error('DATABASE_URL must be a SQLite file path such as data/event-ticketing.db');
  }
  return value.replace(/^file:/, '');
};

/** How long an unpaid booking keeps its seats. */
const resolveHoldMinutes = (): number => {
  const minutes = Number(process.env.BOOKING_HOLD_MINUTES || 15);
  if (!(minutes > 0)) throw new Error('BOOKING_HOLD_MINUTES must be a positive number');
  return minutes;
};

const resolveMaxUnpaidTickets = (): number => {
  const max = Number(process.env.MAX_UNPAID_TICKETS || 10);
  if (!Number.isInteger(max) || max <= 0) throw new Error('MAX_UNPAID_TICKETS must be a positive whole number');
  return max;
};

/** Where the website is, for the links in emails. */
const resolveAppUrl = (): string => {
  const url = process.env.APP_URL || (nodeEnv === 'production' ? '' : 'http://localhost:5173');
  if (!/^https?:\/\//.test(url)) throw new Error('APP_URL must be the address of the website, e.g. https://tickets.example.com');
  return url.replace(/\/+$/, '');
};

/** Number of reverse proxies in front of the app, so the visitor's own address is seen. */
const resolveTrustProxy = (): number => {
  const hops = Number(process.env.TRUST_PROXY || 0);
  if (!Number.isInteger(hops) || hops < 0) throw new Error('TRUST_PROXY must be 0 or a number of proxies');
  return hops;
};

export const env = {
  nodeEnv,
  port: parsePort(process.env.PORT),
  databaseFile: resolveDatabaseFile(),
  jwtSecret: resolveJwtSecret(),
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1h',
  bookingHoldMinutes: resolveHoldMinutes(),
  trustProxy: resolveTrustProxy(),
  maxUnpaidTickets: resolveMaxUnpaidTickets(),
  appUrl: resolveAppUrl(),
} as const;
