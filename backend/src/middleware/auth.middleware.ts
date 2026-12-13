import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';
import { UserRole } from '../models/user.model';

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthenticatedUser;
    /** Exact request bytes of a JSON body, for verifying webhook signatures. */
    rawBody?: Buffer;
  }
}

const VALID_ROLES: readonly string[] = ['customer', 'organizer', 'admin'];

/** Verifies the Bearer token and attaches the user to the request. 401 if missing/invalid/expired. */
export const authenticate = (req: Request, _res: Response, next: NextFunction): void => {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(new AppError('Authentication required', 401));
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });

    if (
      typeof payload === 'string' ||
      typeof payload.sub !== 'string' ||
      typeof payload.role !== 'string' ||
      !VALID_ROLES.includes(payload.role)
    ) {
      return next(new AppError('Invalid token', 401));
    }

    req.user = { id: payload.sub, role: payload.role as UserRole };
    next();
  } catch {
    next(new AppError('Invalid or expired token', 401));
  }
};

/** Requires an authenticated user with one of the given roles. Must run after `authenticate`. */
export const requireRole =
  (...roles: UserRole[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }
    if (!roles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to perform this action', 403));
    }
    next();
  };
