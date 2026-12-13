import MailComposer from 'nodemailer/lib/mail-composer';

/** Gmail over HTTPS, which works on hosts that block SMTP. Set up with `npm run gmail:auth`. */

export const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const TIMEOUT_MS = 15_000;

export interface GmailSettings {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

export const gmailSettings = (): GmailSettings | undefined => {
  const { GMAIL_CLIENT_ID: clientId, GMAIL_CLIENT_SECRET: clientSecret, GMAIL_REFRESH_TOKEN: refreshToken } = process.env;
  return clientId && clientSecret && refreshToken ? { clientId, clientSecret, refreshToken } : undefined;
};

// Google's access tokens last about an hour.
let cached: { refreshToken: string; accessToken: string; expiresAt: number } | undefined;

const accessToken = async ({ clientId, clientSecret, refreshToken }: GmailSettings): Promise<string> => {
  if (cached?.refreshToken === refreshToken && cached.expiresAt > Date.now()) return cached.accessToken;

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = (await res.json()) as { access_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !body.access_token) {
    throw new Error(`Google sign-in failed (${body.error ?? res.status}). Run "npm run gmail:auth" again.`);
  }
  // A minute early, so it can't run out on the way.
  cached = { refreshToken, accessToken: body.access_token, expiresAt: Date.now() + ((body.expires_in ?? 0) - 60) * 1000 };
  return body.access_token;
};

export const sendWithGmail = async (
  settings: GmailSettings,
  mail: { from?: string; to: string; subject: string; text: string },
): Promise<void> => {
  // Builds the message with the headers safely encoded.
  const message = await new MailComposer(mail).compile().build();

  const res = await fetch(SEND_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken(settings)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw: message.toString('base64url') }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.ok) return;

  if (res.status === 401) cached = undefined;
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  throw new Error(body.error?.message ?? `Gmail refused the email (${res.status})`);
};
