import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';

// Errors from Express internals (e.g. body-parser on malformed JSON) carry their own 4xx status.
const resolveStatusCode = (err: unknown): number => {
  if (err instanceof AppError) return err.statusCode;
  if (typeof err === 'object' && err !== null) {
    const status = (err as { status?: unknown; statusCode?: unknown }).status ?? (err as { statusCode?: unknown }).statusCode;
    if (typeof status === 'number' && status >= 400 && status < 600) return status;
  }
  return 500;
};

// Express identifies error handlers by their 4-argument signature, so _next must stay.
export const errorHandler = (err: unknown, _req: Request, res: Response, _next: NextFunction): void => {
  const error = err instanceof Error ? err : new Error(String(err));
  const statusCode = resolveStatusCode(err);
  const isServerError = statusCode >= 500;

  if (isServerError) {
    console.error(error);
  }

  res.status(statusCode).json({
    status: 'error',
    message: isServerError && env.nodeEnv === 'production' ? 'Internal server error' : error.message,
    ...(env.nodeEnv !== 'production' && { stack: error.stack }),
  });
};
