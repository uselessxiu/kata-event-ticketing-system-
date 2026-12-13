import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import * as refundsService from '../services/refunds.service';
import { isUuid } from '../utils/validation';

// Routes run behind `authenticate` (and POST behind `requireRole('admin')`), so req.user is always set.

const MAX_REASON_LENGTH = 500;

/** Optional free text: omitted/blank -> undefined; non-string or too long -> 400. */
const parseReason = (value: unknown): string | undefined => {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new AppError('reason must be a string', 400);

  const reason = value.trim();
  if (reason.length > MAX_REASON_LENGTH) {
    throw new AppError(`reason must be at most ${MAX_REASON_LENGTH} characters`, 400);
  }
  return reason || undefined;
};

export const createRefund = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { bookingId, reason } = req.body ?? {};

    if (!isUuid(bookingId)) throw new AppError('bookingId must be a valid booking id', 400);
    const parsedReason = parseReason(reason);

    // Any `amount` in the body is ignored on purpose: refunds are always for the full payment.
    res.status(201).json(await refundsService.refundBooking(bookingId, parsedReason));
  } catch (err) {
    next(err);
  }
};

export const listRefunds = (req: Request, res: Response, next: NextFunction): void => {
  try {
    res.status(200).json(refundsService.listRefundsFor(req.user!));
  } catch (err) {
    next(err);
  }
};

export const getRefundById = (req: Request, res: Response, next: NextFunction): void => {
  try {
    const id = String(req.params.id);
    if (!isUuid(id)) throw new AppError('Invalid refund id', 400);

    res.status(200).json(refundsService.getRefundFor(id, req.user!));
  } catch (err) {
    next(err);
  }
};
