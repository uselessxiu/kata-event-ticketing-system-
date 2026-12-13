import nodemailer from 'nodemailer';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/** Sends through the SMTP server in the environment (see .env.example). */
export const sendMail = async (mail: Mail): Promise<void> => {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, MAIL_FROM, NODE_ENV } = process.env;

  if (!SMTP_HOST) {
    // The links log someone in, so they are never written to a production log.
    if (NODE_ENV === 'production') console.error('Email not sent: SMTP_HOST is not configured');
    else if (NODE_ENV !== 'test') console.log(`[email to ${mail.to}] ${mail.subject}\n${mail.text}`);
    return;
  }

  const port = Number(SMTP_PORT || 587);
  await nodemailer
    .createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
    })
    .sendMail({ from: MAIL_FROM || SMTP_USER, ...mail });
};
