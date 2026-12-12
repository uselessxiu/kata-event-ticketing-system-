import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { UserRole } from '../../models/user.model';

// Admins cannot self-register, so tests sign tokens directly with the app's secret.
export const tokenFor = (role: UserRole, options: jwt.SignOptions = { expiresIn: '1h' }): string =>
  jwt.sign({ sub: `test-${role}-id`, role }, env.jwtSecret, options);

export const bearer = (token: string): string => `Bearer ${token}`;
