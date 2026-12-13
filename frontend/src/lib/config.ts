// The backend uses a fake payment gateway that accepts this token. Replace the "Pay" flow with the
// provider's client SDK (which produces a real token from card details) before going to production.
export const TEST_PAYMENT_TOKEN = 'tok_visa'
