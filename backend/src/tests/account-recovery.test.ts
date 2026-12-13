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
const confirm = (verifyToken: string) => anonymous('/api/auth/verify-email', { token: verifyToken });

describe('email confirmation', () => {
  it('sends a confirmation link on registration', async () => {
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(email);
    expect(sent[0].text).toContain('http://app.test/verify-email?token=');
    expect((await as(token).get('/api/auth/me')).body.emailVerified).toBe(false);
  });

  it('is required before booking', async () => {
    const eventId = await createEvent();
    const res = await as(token).post('/api/bookings', { eventId });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/confirm your email/i);
  });

  it('confirms the address and then allows booking', async () => {
    expect((await confirm(linkToken(sent[0]))).status).toBe(200);

    expect((await as(token).get('/api/auth/me')).body.emailVerified).toBe(true);
    expect((await as(token).post('/api/bookings', { eventId: await createEvent() })).status).toBe(201);
  });

  it('accepts a link only once, and no made-up ones', async () => {
    const link = linkToken(sent[0]);
    await confirm(link);
    expect((await confirm(link)).status).toBe(400);
    expect((await confirm('made-up')).status).toBe(400);
  });

  it('can send the link again', async () => {
    expect((await as(token).post('/api/auth/resend-verification')).status).toBe(200);
    expect(sent).toHaveLength(2);
    expect((await confirm(linkToken(sent[1]))).status).toBe(200);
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

  it('cannot use a confirmation link to reset a password', async () => {
    expect((await reset(linkToken(sent[0]))).status).toBe(400);
  });
});
