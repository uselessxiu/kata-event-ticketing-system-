import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';

// TDD scaffold: handlers are thin and unimplemented.
const notImplemented = (name: string, next: NextFunction): void => {
  next(new AppError(`Not implemented: ${name}`, 501));
};

export const createEvent = (_req: Request, _res: Response, next: NextFunction): void =>
  notImplemented('createEvent', next);

export const listEvents = (_req: Request, _res: Response, next: NextFunction): void =>
  notImplemented('listEvents', next);

export const getEventById = (_req: Request, _res: Response, next: NextFunction): void =>
  notImplemented('getEventById', next);
