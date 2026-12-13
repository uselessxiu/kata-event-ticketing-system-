import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import { UserRole } from '../models/user.model';
import { assertSessionActive } from '../services/session.service';
import { TokenUser, verifyToken } from '../utils/token';

export type AuthenticatedUser = TokenUser;

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthenticatedUser;
    /** Exact request bytes of a JSON body, for verifying webhook signatures. */
    rawBody?: Buffer;
  }
}

/** Verifies the Bearer token and attaches the user to the request. 401 if missing/invalid/expired. */
export const authenticate = (req: Request, _res: Response, next: NextFunction): void => {
  const [scheme, token, ...rest] = (req.headers.authorization ?? '').split(' ');

  if (scheme !== 'Bearer' || !token || rest.length > 0) {
    return next(new AppError('Authentication required', 401));
  }

  try {
    const user = verifyToken(token);
    assertSessionActive(token, user.id);
    req.user = user;
    next();
  } catch (err) {
    next(err);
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
