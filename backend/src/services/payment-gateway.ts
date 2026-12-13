export interface ChargeRequest {
  amount: number;
  currency: 'USD';
  token: string; // opaque token issued by the provider's client SDK; never a raw card number
}

export type ChargeResult = { ok: true; reference: string } | { ok: false; reason: string };

/**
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
  currency: 'USD';
}

export type RefundResult = { ok: true } | { ok: false; reason: string };

/** Stand-in for the provider's refund call. Replace the body with the real SDK call. */
export const refund = async (_request: RefundRequest): Promise<RefundResult> => ({ ok: true });
