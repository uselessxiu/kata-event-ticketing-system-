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

const resolveJwtSecret = (): string => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (nodeEnv === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }
  return 'dev-only-insecure-secret';
};

export const env = {
  nodeEnv,
  port: parsePort(process.env.PORT),
  jwtSecret: resolveJwtSecret(),
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1h',
} as const;
