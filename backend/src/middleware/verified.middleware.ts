import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import { findUserById } from '../models/user.model';

/** Stops accounts whose email address hasn't been confirmed. Must run after `authenticate`. */
export const requireVerifiedEmail = (req: Request, _res: Response, next: NextFunction): void => {
  const user = findUserById(req.user!.id);
  if (user && !user.emailVerified) {
    return next(new AppError('Please confirm your email address first. Check your inbox for the link.', 403));
  }
  next();
};
