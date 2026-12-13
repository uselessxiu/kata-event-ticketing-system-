// Used only while the backend has no Razorpay keys: its fake gateway understands these tokens.
// Real payments happen inside Razorpay's own window, so this app never sees card numbers.
export const TEST_PAYMENT_TOKENS = [
  { token: 'tok_visa', label: 'Test payment that succeeds' },
  { token: 'tok_declined', label: 'Test payment that is declined' },
]
