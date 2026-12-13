import jwt from 'jsonwebtoken';
import { AppError } from '../errors/AppError';
import { isRevoked, revokeToken } from '../models/session.model';
import { findUserById } from '../models/user.model';
import { sha256 } from '../utils/random';

// A signed token stays valid until it expires, so logging out has to be remembered here.

/** Throws 401 if a correctly signed token was logged out, or predates a password reset. */
export const assertSessionActive = (token: string, userId: string): void => {
  const version = (jwt.decode(token) as { ver?: number }).ver ?? 0;
  const user = findUserById(userId);
  if (isRevoked(sha256(token)) || (user && (user.tokenVersion ?? 0) !== version)) {
    throw new AppError('Invalid or expired token', 401);
  }
};

export const endSession = (token: string): void => {
  const { exp } = jwt.decode(token) as { exp: number };
  revokeToken(sha256(token), new Date(exp * 1000));
};
