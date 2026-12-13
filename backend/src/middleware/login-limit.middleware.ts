import { NextFunction, Request, Response } from 'express';

// Not implemented yet: see src/tests/login-limit.test.ts.
export const limitLogins = (_req: Request, _res: Response, next: NextFunction): void => next();

export const resetLoginLimiter = (): void => {};
