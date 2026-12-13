import { NextFunction, Request, Response } from 'express';
import { razorpayEnabled } from '../config/razorpay';
import { AppError } from '../errors/AppError';
import { isValidWebhookSignature } from '../services/razorpay';
import * as razorpayPayments from '../services/razorpay-payments.service';
import { isUuid } from '../utils/validation';

export const getConfig = (_req: Request, res: Response): void => {
  res.status(200).json({ provider: razorpayEnabled() ? 'razorpay' : 'test' });
};

export const createOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { bookingId } = req.body ?? {};
    if (!isUuid(bookingId)) throw new AppError('bookingId must be a valid booking id', 400);
    res.status(201).json(await razorpayPayments.startCheckout(bookingId, req.user!.id));
  } catch (err) {
    next(err);
  }
};

export const verifyPayment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { bookingId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body ?? {};
    if (!isUuid(bookingId)) throw new AppError('bookingId must be a valid booking id', 400);
    for (const value of [razorpay_order_id, razorpay_payment_id, razorpay_signature]) {
      if (typeof value !== 'string' || value === '') throw new AppError('Payment details are missing', 400);
    }

    const payment = await razorpayPayments.confirmCheckout({
      userId: req.user!.id,
      bookingId,
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });
    res.status(201).json(payment);
  } catch (err) {
    next(err);
  }
};

export const webhook = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const signature = req.header('x-razorpay-signature') ?? '';
    if (!req.rawBody || !isValidWebhookSignature(req.rawBody, signature)) {
      throw new AppError('Invalid webhook signature', 400);
    }

    const entity = req.body?.payload?.payment?.entity;
    if (req.body?.event === 'payment.captured' && typeof entity?.order_id === 'string' && typeof entity?.id === 'string') {
      await razorpayPayments.handleCapturedPayment(entity.order_id, entity.id);
    }
    res.status(200).json({ received: true });
  } catch (err) {
    next(err);
  }
};
