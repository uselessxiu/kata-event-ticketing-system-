import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';

// TDD scaffold: handlers are thin and unimplemented.
const notImplemented = (name: string, next: NextFunction): void => {
  next(new AppError(`Not implemented: ${name}`, 501));
};

export const createPayment = (_req: Request, _res: Response, next: NextFunction): void =>
  notImplemented('createPayment', next);

export const listMyPayments = (_req: Request, _res: Response, next: NextFunction): void =>
  notImplemented('listMyPayments', next);

export const getPaymentById = (_req: Request, _res: Response, next: NextFunction): void =>
  notImplemented('getPaymentById', next);
