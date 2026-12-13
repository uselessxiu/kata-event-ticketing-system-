/**
 * One-time sign-in that lets the app send email from your Gmail address. Needs GMAIL_CLIENT_ID and
 * GMAIL_CLIENT_SECRET in .env (a "Desktop app" OAuth client). Saves GMAIL_REFRESH_TOKEN there.
 */
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import path from 'node:path';
import dotenv from 'dotenv';
import { TOKEN_URL } from '../services/gmail';

const ENV_FILE = path.resolve(__dirname, '../../.env');
dotenv.config({ path: ENV_FILE });

const { GMAIL_CLIENT_ID: clientId, GMAIL_CLIENT_SECRET: clientSecret } = process.env;
if (!clientId || !clientSecret) {
  console.error('Put GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in backend/.env first.');
  process.exit(1);
}

const save = (refreshToken: string): void => {
  const line = `GMAIL_REFRESH_TOKEN=${refreshToken}`;
  const text = readFileSync(ENV_FILE, 'utf8');
  writeFileSync(
    ENV_FILE,
    /^GMAIL_REFRESH_TOKEN=.*$/m.test(text) ? text.replace(/^GMAIL_REFRESH_TOKEN=.*$/m, line) : `${text.trimEnd()}\n${line}\n`,
  );
};

const state = randomBytes(16).toString('hex');
const verifier = randomBytes(32).toString('base64url');
let redirectUri = '';

const server = createServer(async (req, res) => {
  const query = new URL(req.url ?? '/', redirectUri).searchParams;
  // Anything else, such as the browser asking for an icon, or a reply we did not ask for.
  if (query.get('state') !== state) return void res.writeHead(404).end();

  const finish = (message: string, exitCode: number) => {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end(message);
    console.log(message);
    process.exitCode = exitCode;
    server.close();
    server.closeAllConnections();
  };

  try {
    const code = query.get('code');
    if (!code) return finish(`Google did not allow access (${query.get('error')}).`, 1);

    const reply = await fetch(TOKEN_URL, {
      method: 'POST',
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        code_verifier: verifier,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const body = (await reply.json()) as { refresh_token?: string; error?: string };
    if (!body.refresh_token) return finish(`Google sign-in failed (${body.error ?? reply.status}).`, 1);

    save(body.refresh_token);
    finish('Done. GMAIL_REFRESH_TOKEN is saved in backend/.env. You can close this tab.', 0);
  } catch (err) {
    finish(`Google sign-in failed: ${(err as Error).message}`, 1);
  }
});

server.listen(0, '127.0.0.1', () => {
  redirectUri = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/gmail.send',
    access_type: 'offline',
    prompt: 'consent',
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString();
  console.log(`Open this link, choose the Gmail account to send from, and allow access:\n\n${url}\n`);
});
