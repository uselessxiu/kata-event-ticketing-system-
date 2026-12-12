import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import { PaymentMethod } from '../models/payment.model';
import * as paymentsService from '../services/payments.service';
import { isUuid } from '../utils/validation';

// Routes run behind `authenticate`, so req.user is always set here.

const METHODS: readonly PaymentMethod[] = ['card', 'wallet'];

export const createPayment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { bookingId, method, token } = req.body ?? {};

    if (!isUuid(bookingId)) throw new AppError('bookingId must be a valid booking id', 400);
    if (!METHODS.includes(method)) throw new AppError(`method must be one of: ${METHODS.join(', ')}`, 400);
    if (typeof token !== 'string' || token.trim() === '') throw new AppError('token is required', 400);

    // Note: the request body (which holds the token) is deliberately never logged.
    const payment = await paymentsService.createPayment({
      userId: req.user!.id,
      bookingId,
      method,
      token: token.trim(),
    });
    res.status(201).json(payment);
  } catch (err) {
    next(err);
  }
};

export const listMyPayments = (req: Request, res: Response, next: NextFunction): void => {
  try {
    res.status(200).json(paymentsService.listUserPayments(req.user!.id));
  } catch (err) {
    next(err);
  }
};

export const getPaymentById = (req: Request, res: Response, next: NextFunction): void => {
  try {
    const id = String(req.params.id);
    if (!isUuid(id)) throw new AppError('Invalid payment id', 400);

    res.status(200).json(paymentsService.getUserPayment(id, req.user!.id));
  } catch (err) {
    next(err);
  }
};
