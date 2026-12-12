import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';

// TDD scaffold: handlers are thin and unimplemented.
const notImplemented = (name: string, next: NextFunction): void => {
  next(new AppError(`Not implemented: ${name}`, 501));
};

export const createBooking = (_req: Request, _res: Response, next: NextFunction): void =>
  notImplemented('createBooking', next);

export const listMyBookings = (_req: Request, _res: Response, next: NextFunction): void =>
  notImplemented('listMyBookings', next);

export const getBookingById = (_req: Request, _res: Response, next: NextFunction): void =>
  notImplemented('getBookingById', next);
