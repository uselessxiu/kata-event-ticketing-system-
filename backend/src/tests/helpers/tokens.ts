import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { UserRole } from '../../models/user.model';

// Admins cannot self-register, so tests sign tokens directly with the app's secret.
// Pass `userId` to simulate two distinct users with the same role.
export const tokenFor = (
  role: UserRole,
  options: jwt.SignOptions = { expiresIn: '1h' },
  userId: string = `test-${role}-id`,
): string =>
  jwt.sign({ sub: userId, role }, env.jwtSecret, {
    issuer: 'event-ticketing-api',
    audience: 'event-ticketing-app',
    ...options,
  });

export const bearer = (token: string): string => `Bearer ${token}`;
