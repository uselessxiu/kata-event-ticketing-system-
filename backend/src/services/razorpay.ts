import { createHmac, timingSafeEqual } from 'node:crypto';
import { razorpayConfig, razorpayEnabled } from '../config/razorpay';
import { AppError } from '../errors/AppError';

// A thin client for the few Razorpay REST calls we need. Amounts are always in paise.
const API = 'https://api.razorpay.com/v1';
const TIMEOUT_MS = 10_000;

export interface RazorpayPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
  method: string;
}

const call = async <T>(path: string, body?: object): Promise<T> => {
  if (!razorpayEnabled()) throw new AppError('Online payments are not configured', 503);
  const { keyId, keySecret } = razorpayConfig();

  try {
    const res = await fetch(`${API}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return (await res.json()) as T;

    // Razorpay's description is safe to log (it never echoes credentials) but not to show customers.
    const detail = (await res.json().catch(() => null)) as { error?: { description?: string } } | null;
    console.error(`Razorpay ${path} failed with ${res.status}: ${detail?.error?.description ?? 'no detail'}`);
  } catch (err) {
    console.error(`Razorpay ${path} could not be reached: ${(err as Error).message}`);
  }
  throw new AppError('The payment provider could not be reached. Please try again.', 502);
};

export const createOrder = (amount: number, receipt: string) =>
  call<{ id: string }>('/orders', { amount, currency: 'INR', receipt });

export const fetchOrderPayments = (orderId: string) =>
  call<{ items: RazorpayPayment[] }>(`/orders/${encodeURIComponent(orderId)}/payments`);

export const fetchPayment = (paymentId: string) => call<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}`);

export const capturePayment = (paymentId: string, amount: number) =>
  call<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}/capture`, { amount, currency: 'INR' });

export const refundPayment = (paymentId: string, amount: number) =>
  call<{ id: string; status: string }>(`/payments/${encodeURIComponent(paymentId)}/refund`, { amount });

const matches = (secret: string, content: string | Buffer, signature: string): boolean => {
  if (!secret) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(content).digest('hex'));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
};

/** Proof from Razorpay Checkout that this payment belongs to this order. */
export const isValidCheckoutSignature = (orderId: string, paymentId: string, signature: string): boolean =>
  matches(razorpayConfig().keySecret, `${orderId}|${paymentId}`, signature);

export const isValidWebhookSignature = (rawBody: Buffer, signature: string): boolean =>
  matches(razorpayConfig().webhookSecret, rawBody, signature);
