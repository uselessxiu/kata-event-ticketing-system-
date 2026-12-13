process.env.RAZORPAY_KEY_ID = '';
process.env.RAZORPAY_KEY_SECRET = '';
process.env.RAZORPAY_WEBHOOK_SECRET = '';
// Every test file gets its own throwaway database, never the developer's.
process.env.DATABASE_URL = ':memory:';
// No real email.
process.env.SMTP_HOST = '';
process.env.APP_URL = 'http://app.test';
