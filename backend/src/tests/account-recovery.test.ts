import { anonymous, as, captureMail, createEvent, linkToken } from './helpers/api';
import type { Mail } from '../services/mailer';

const PASSWORD = 'Password123!';
const NEW_PASSWORD = 'N3w-password!';
let round = 0;
let email: string;
let token: string;
let sent: Mail[];

beforeEach(async () => {
  sent = captureMail();
  email = `rec${++round}@example.test`;
  token = (await anonymous('/api/auth/register', { name: 'Rae', email, password: PASSWORD })).body.token;
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const login = (password: string) => anonymous('/api/auth/login', { email, password });
const forgot = (address = email) => anonymous('/api/auth/forgot-password', { email: address });
const reset = (resetToken: string, password = NEW_PASSWORD) =>
  anonymous('/api/auth/reset-password', { token: resetToken, password });
const codeIn = (mail: Mail | undefined): string => /\b\d{6}\b/.exec(mail?.text ?? '')?.[0] ?? '';
/** A code that is definitely not the one sent. */
const wrongCode = () => (codeIn(sent[0]) === '000000' ? '111111' : '000000');
const confirm = (code: unknown, as_ = token) => as(as_).post('/api/auth/verify-email', { code });
const verified = async () => (await as(token).get('/api/auth/me')).body.emailVerified;
const minutesLater = (minutes: number) => {
  const later = Date.now() + minutes * 60 * 1000;
  jest.spyOn(Date, 'now').mockReturnValue(later);
};

describe('email confirmation by code', () => {
  it('emails a 6-digit code on registration, and no link', async () => {
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(email);
    expect(codeIn(sent[0])).toMatch(/^\d{6}$/);
    expect(sent[0].text).not.toContain('http');
    expect(await verified()).toBe(false);
  });

  it('is required before booking', async () => {
    const res = await as(token).post('/api/bookings', { eventId: await createEvent() });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/confirm your email/i);
  });

  it('confirms the address with the right code and then allows booking', async () => {
    const res = await confirm(` ${codeIn(sent[0])} `);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ email, emailVerified: true });
    expect((await as(token).post('/api/bookings', { eventId: await createEvent() })).status).toBe(201);
  });

  it('needs the person to be logged in', async () => {
    expect((await anonymous('/api/auth/verify-email', { code: codeIn(sent[0]) })).status).toBe(401);
  });

  it('does not accept one person\'s code for another account', async () => {
    const other = (await anonymous('/api/auth/register', { name: 'Ola', email: `other-${email}`, password: PASSWORD })).body.token;
    expect((await confirm(codeIn(sent[0]), other)).status).toBe(400);
  });

  it.each([undefined, '', '12345', 'abcdef', 123456])('rejects %p without counting it as a try', async (code) => {
    for (let i = 0; i < 6; i += 1) expect((await confirm(code)).status).toBe(400);
    expect((await confirm(codeIn(sent[0]))).status).toBe(200);
  });

  it('says how many tries are left', async () => {
    const res = await confirm(wrongCode());
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/4 tries left/);
  });

  it('stops working after 5 wrong tries', async () => {
    for (let i = 0; i < 5; i += 1) await confirm(wrongCode());

    expect((await confirm(codeIn(sent[0]))).status).toBe(400);
    expect(await verified()).toBe(false);
  });

  it('expires after 10 minutes', async () => {
    minutesLater(11);
    expect((await confirm(codeIn(sent[0]))).status).toBe(400);
  });

  it('can be sent again, which replaces the old code and restores the tries', async () => {
    for (let i = 0; i < 4; i += 1) await confirm(wrongCode());
    expect((await as(token).post('/api/auth/resend-verification')).status).toBe(200);
    expect(sent).toHaveLength(2);

    if (codeIn(sent[0]) !== codeIn(sent[1])) expect((await confirm(codeIn(sent[0]))).status).toBe(400);
    expect((await confirm(codeIn(sent[1]))).status).toBe(200);
    expect((await as(token).post('/api/auth/resend-verification')).status).toBe(409);
  });
});

describe('forgotten password', () => {
  it('answers the same whether or not the account exists', async () => {
    const known = await forgot();
    const unknown = await forgot('nobody@example.test');

    expect(known.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    expect(sent.filter((m) => m.to === 'nobody@example.test')).toHaveLength(0);
  });

  it('rejects something that is not an email address', async () => {
    expect((await forgot('not-an-email')).status).toBe(400);
  });

  it('sends a link that sets a new password', async () => {
    await forgot();
    expect(sent[1].text).toContain('http://app.test/reset-password?token=');

    expect((await reset(linkToken(sent[1]))).status).toBe(200);

    expect((await login(PASSWORD)).status).toBe(401);
    expect((await login(NEW_PASSWORD)).status).toBe(200);
  });

  it('ends every existing session', async () => {
    await forgot();
    await reset(linkToken(sent[1]));

    expect((await as(token).get('/api/auth/me')).status).toBe(401);
    const fresh = (await login(NEW_PASSWORD)).body.token;
    expect((await as(fresh).get('/api/auth/me')).status).toBe(200);
  });

  it('accepts a link only once', async () => {
    await forgot();
    await reset(linkToken(sent[1]));
    expect((await reset(linkToken(sent[1]), 'another-pass-1')).status).toBe(400);
  });

  it('refuses a link after 30 minutes', async () => {
    await forgot();
    const later = Date.now() + 31 * 60 * 1000;
    jest.spyOn(Date, 'now').mockReturnValue(later);
    expect((await reset(linkToken(sent[1]))).status).toBe(400);
  });

  it('refuses a short password without using up the link', async () => {
    await forgot();
    expect((await reset(linkToken(sent[1]), 'short')).status).toBe(400);
    expect((await reset(linkToken(sent[1]))).status).toBe(200);
  });

  it('cannot use a confirmation code to reset a password', async () => {
    expect((await reset(codeIn(sent[0]))).status).toBe(400);
  });
});
