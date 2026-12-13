import { refundPayment } from './razorpay';

export interface ChargeRequest {
  amount: number;
  currency: 'INR';
  token: string; // opaque token issued by the provider's client SDK; never a raw card number
}

export type ChargeResult = { ok: true; reference: string } | { ok: false; reason: string };

/**
 * Fake payments for local development and tests. Real money goes through Razorpay
 * (see razorpay.ts); this charge is refused when Razorpay is configured.
 *
 * Stand-in for a real provider (Stripe, etc.). It is async on purpose: real gateways take network
 * time, which is why the payments service guards against concurrent duplicate charges.
 * Behaviour mirrors provider test tokens: anything starting with "tok_declined" is declined.
 * Replace the body of `charge` with the real SDK call; the rest of the app stays the same.
 */
export const charge = async ({ token }: ChargeRequest): Promise<ChargeResult> => {
  if (token.startsWith('tok_declined')) {
    return { ok: false, reason: 'card_declined' };
  }
  return { ok: true, reference: `ch_${Date.now().toString(36)}` };
};

export interface RefundRequest {
  paymentId: string;
  amount: number;
  currency: 'INR';
  /** Set for Razorpay payments, which are refunded for real. */
  providerPaymentId?: string;
}

export type RefundResult = { ok: true } | { ok: false; reason: string };

/** Refunds through Razorpay when the money was taken there; test payments have nothing to return. */
export const refund = async ({ providerPaymentId, amount }: RefundRequest): Promise<RefundResult> => {
  if (!providerPaymentId) return { ok: true };
  try {
    const result = await refundPayment(providerPaymentId, Math.round(amount * 100));
    return result.status === 'failed' ? { ok: false, reason: 'refund_failed' } : { ok: true };
  } catch {
    return { ok: false, reason: 'provider_error' };
  }
};
