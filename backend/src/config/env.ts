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

export const env = {
  nodeEnv,
  port: parsePort(process.env.PORT),
  jwtSecret: resolveJwtSecret(),
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1h',
} as const;
