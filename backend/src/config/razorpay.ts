/**
 * Razorpay credentials from the environment (see .env.example). Read when needed rather than at
 * start-up. The secrets never leave the server; only the key id is sent to the browser.
 */
export const razorpayConfig = () => ({
  keyId: process.env.RAZORPAY_KEY_ID ?? '',
  keySecret: process.env.RAZORPAY_KEY_SECRET ?? '',
  webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? '',
});

export const razorpayEnabled = (): boolean => {
  const { keyId, keySecret } = razorpayConfig();
  return keyId !== '' && keySecret !== '';
};
