import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';
import { UserRole } from '../models/user.model';

// The one place tokens are signed and checked, so the two can't drift apart.
const ALGORITHM = 'HS256';
const ISSUER = 'event-ticketing-api';
const AUDIENCE = 'event-ticketing-app';
const ROLES: readonly string[] = ['customer', 'organizer', 'admin'];

export interface TokenUser {
  id: string;
  role: UserRole;
}

// `jti` keeps two logins in the same second apart, so logging out ends only one of them.
export const signToken = ({ id, role, tokenVersion }: TokenUser & { tokenVersion?: number }): string =>
  jwt.sign({ sub: id, role, ver: tokenVersion ?? 0, jti: randomUUID() }, env.jwtSecret, {
    algorithm: ALGORITHM,
    issuer: ISSUER,
    audience: AUDIENCE,
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });

/**
 * Returns who the token belongs to, or throws 401. The signature, algorithm, issuer, audience and
 * time limits must all check out, and every claim we rely on must be present.
 */
export const verifyToken = (token: string): TokenUser => {
  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: [ALGORITHM], issuer: ISSUER, audience: AUDIENCE });
  } catch {
    throw new AppError('Invalid or expired token', 401);
  }

  // The library only checks `exp` when it is there, so a token without one would never expire.
  if (
    typeof payload === 'string' ||
    typeof payload.exp !== 'number' ||
    typeof payload.iat !== 'number' ||
    typeof payload.sub !== 'string' ||
    payload.sub === '' ||
    !ROLES.includes(payload.role)
  ) {
    throw new AppError('Invalid token', 401);
  }

  return { id: payload.sub, role: payload.role as UserRole };
};
