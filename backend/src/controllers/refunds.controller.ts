import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';

// TDD scaffold: handlers are thin and unimplemented.
const notImplemented = (name: string, next: NextFunction): void => {
  next(new AppError(`Not implemented: ${name}`, 501));
};

export const createRefund = (_req: Request, _res: Response, next: NextFunction): void =>
  notImplemented('createRefund', next);

export const listRefunds = (_req: Request, _res: Response, next: NextFunction): void =>
  notImplemented('listRefunds', next);

export const getRefundById = (_req: Request, _res: Response, next: NextFunction): void =>
  notImplemented('getRefundById', next);
