import nodemailer from 'nodemailer';
import { gmailSettings, sendWithGmail } from './gmail';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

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
 * Sends through the Gmail API if it is set up, otherwise the configured SMTP server. With neither,
 * emails are printed outside production.
 */
export const sendMail = async (mail: Mail): Promise<void> => {
  const { SMTP_USER, MAIL_FROM, NODE_ENV } = process.env;
  const from = MAIL_FROM || SMTP_USER;

  const gmail = gmailSettings();
  if (gmail) return sendWithGmail(gmail, { from, ...mail });

  const smtp = smtpSettings();
  if (!smtp) {
    // The codes and links unlock accounts, so they are never written to a production log.
    if (NODE_ENV === 'production') console.error('Email not sent: neither the Gmail API nor SMTP is configured');
    else if (NODE_ENV !== 'test') console.log(`[email to ${mail.to}] ${mail.subject}\n${mail.text}`);
    return;
  }

  await nodemailer.createTransport(smtp).sendMail({ from, ...mail });
};
