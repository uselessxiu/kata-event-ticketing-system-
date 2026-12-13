import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';

// TDD scaffold: handlers are unimplemented.
const notImplemented = (name: string, next: NextFunction): void => {
  next(new AppError(`Not implemented: ${name}`, 501));
};

export const getConfig = (_req: Request, _res: Response, next: NextFunction): void => notImplemented('getConfig', next);

export const createOrder = (_req: Request, _res: Response, next: NextFunction): void => notImplemented('createOrder', next);

export const verifyPayment = (_req: Request, _res: Response, next: NextFunction): void =>
  notImplemented('verifyPayment', next);

export const webhook = (_req: Request, _res: Response, next: NextFunction): void => notImplemented('webhook', next);
