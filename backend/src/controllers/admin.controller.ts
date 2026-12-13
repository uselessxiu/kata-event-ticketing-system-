import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';

// TDD scaffold: handlers are unimplemented.
const notImplemented = (name: string, next: NextFunction): void => {
  next(new AppError(`Not implemented: ${name}`, 501));
};

export const getStats = (_req: Request, _res: Response, next: NextFunction): void => notImplemented('getStats', next);

export const listEvents = (_req: Request, _res: Response, next: NextFunction): void => notImplemented('listEvents', next);

export const listBookings = (_req: Request, _res: Response, next: NextFunction): void =>
  notImplemented('listBookings', next);
