import { randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import { Resend } from 'resend';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

// Resend's own test sender. It only delivers to the address of the Resend account.
const TEST_SENDER = 'Event Tickets <onboarding@resend.dev>';
const ATTEMPTS = 3;

/** Network trouble, too many requests and server errors can pass; other refusals will not. */
const worthRetrying = (status: number | null) => status === null || status === 429 || status >= 500;

/** An SMTP server such as Gmail's. Filled in only halfway (no password yet) counts as not set. */
const smtpSettings = () => {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD } = process.env;
  if (!SMTP_HOST || (SMTP_USER && !SMTP_PASSWORD)) return undefined;

  const port = Number(SMTP_PORT || 587);
  return {
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
  };
};

/**
 * Sends through the SMTP server if one is configured, otherwise through Resend (RESEND_API_KEY).
 * With neither, emails are printed outside production. SMTP comes first because Resend without a
 * verified domain only reaches the account owner.
 */
export const sendMail = async (mail: Mail): Promise<void> => {
  const { RESEND_API_KEY, SMTP_USER, MAIL_FROM, NODE_ENV } = process.env;

  const smtp = smtpSettings();
  if (smtp) {
    await nodemailer.createTransport(smtp).sendMail({ from: MAIL_FROM || SMTP_USER, ...mail });
    return;
  }

  if (!RESEND_API_KEY) {
    // The codes and links unlock accounts, so they are never written to a production log.
    if (NODE_ENV === 'production') console.error('Email not sent: neither SMTP nor RESEND_API_KEY is configured');
    else if (NODE_ENV !== 'test') console.log(`[email to ${mail.to}] ${mail.subject}\n${mail.text}`);
    return;
  }

  const resend = new Resend(RESEND_API_KEY);
  const idempotencyKey = randomUUID(); // the same for every retry, so only one email goes out

  for (let attempt = 1; ; attempt += 1) {
    // The SDK reports failures in `error` rather than throwing.
    const { data, error } = await resend.emails.send({ from: MAIL_FROM || TEST_SENDER, ...mail }, { idempotencyKey });
    if (!error) {
      console.log(`Email sent: ${data.id}`);
      return;
    }
    if (attempt === ATTEMPTS || !worthRetrying(error.statusCode)) throw new Error(error.message);
    await new Promise((resolve) => setTimeout(resolve, attempt * 500));
  }
};
