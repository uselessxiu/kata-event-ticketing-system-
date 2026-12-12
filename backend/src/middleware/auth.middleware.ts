import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import { UserRole } from '../models/user.model';

// TDD scaffold: both guards fail closed until implemented.

/** Verifies the Bearer token and attaches the user to the request. 401 if missing/invalid/expired. */
export const authenticate = (_req: Request, _res: Response, next: NextFunction): void => {
  next(new AppError('Not implemented: authenticate', 501));
};

/** Requires an authenticated user with one of the given roles. 403 otherwise. */
export const requireRole =
  (..._roles: UserRole[]) =>
  (_req: Request, _res: Response, next: NextFunction): void => {
    next(new AppError('Not implemented: requireRole', 501));
  };
