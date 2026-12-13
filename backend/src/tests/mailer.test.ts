import { sendMail } from '../services/mailer';

const smtpSend = jest.fn();
const transport = jest.fn();
jest.mock('nodemailer', () => ({
  __esModule: true,
  default: {
    createTransport: (options: unknown) => {
      transport(options);
      return { sendMail: smtpSend };
    },
  },
}));

const mail = { to: 'someone@example.com', subject: 'Hello', text: 'Body' };
const original = { ...process.env };

beforeEach(() => {
  smtpSend.mockReset().mockResolvedValue({});
  transport.mockClear();
  Object.assign(process.env, {
    SMTP_HOST: 'smtp.gmail.com',
    SMTP_PORT: '587',
    SMTP_USER: 'app@gmail.com',
    SMTP_PASSWORD: 'app-password',
    MAIL_FROM: '',
  });
});
afterAll(() => {
  process.env = original;
});

describe('sending email through Gmail (SMTP)', () => {
  it('sends from the Gmail address, to any recipient', async () => {
    await sendMail(mail);

    expect(transport).toHaveBeenCalledWith({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      auth: { user: 'app@gmail.com', pass: 'app-password' },
    });
    expect(smtpSend).toHaveBeenCalledWith({ from: 'app@gmail.com', ...mail });
  });

  it('uses MAIL_FROM when set', async () => {
    process.env.MAIL_FROM = 'Event Tickets <app@gmail.com>';
    await sendMail(mail);
    expect(smtpSend.mock.calls[0][0].from).toBe('Event Tickets <app@gmail.com>');
  });

  it('uses an encrypted connection from the start on port 465', async () => {
    process.env.SMTP_PORT = '465';
    await sendMail(mail);
    expect(transport).toHaveBeenCalledWith(expect.objectContaining({ port: 465, secure: true }));
  });

  it.each(['SMTP_HOST', 'SMTP_PASSWORD'])('sends nothing while %s is empty', async (name) => {
    process.env[name] = '';
    await sendMail(mail);
    expect(smtpSend).not.toHaveBeenCalled();
  });

  it('passes on a refusal', async () => {
    smtpSend.mockRejectedValueOnce(new Error('Invalid login'));
    await expect(sendMail(mail)).rejects.toThrow('Invalid login');
  });
});

describe('sending email through the Gmail API (HTTPS, for hosts that block SMTP)', () => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  let calls: { url: string; init: RequestInit }[];
  let refusal: Response | undefined;
  let round = 0;

  beforeEach(() => {
    calls = [];
    refusal = undefined;
    // A new refresh token each time, so a cached access token is never carried between tests.
    Object.assign(process.env, {
      GMAIL_CLIENT_ID: 'client-id',
      GMAIL_CLIENT_SECRET: 'client-secret',
      GMAIL_REFRESH_TOKEN: `refresh-${(round += 1)}`,
    });
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init = {}) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.endsWith('/token')) return json({ access_token: 'access-1', expires_in: 3600 });
      return refusal ?? json({ id: 'message-1' });
    });
  });
  afterEach(() => jest.restoreAllMocks());

  const sends = () => calls.filter((c) => c.url.endsWith('/messages/send'));
  const message = () => Buffer.from(JSON.parse(String(sends()[0].init.body)).raw, 'base64url').toString();

  it('is used instead of SMTP when configured', async () => {
    await sendMail(mail);

    expect(calls[0].url).toBe('https://oauth2.googleapis.com/token');
    expect(Object.fromEntries(calls[0].init.body as URLSearchParams)).toEqual({
      client_id: 'client-id',
      client_secret: 'client-secret',
      refresh_token: `refresh-${round}`,
      grant_type: 'refresh_token',
    });
    expect(sends()[0].url).toBe('https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
    expect(sends()[0].init.headers).toMatchObject({ Authorization: 'Bearer access-1' });
    expect(message()).toContain('From: app@gmail.com');
    expect(message()).toContain('To: someone@example.com');
    expect(message()).toContain('Subject: Hello');
    expect(smtpSend).not.toHaveBeenCalled();
  });

  it('cannot have headers added through the subject', async () => {
    await sendMail({ ...mail, subject: 'Hi\r\nBcc: thief@example.com' });
    expect(message()).not.toMatch(/^Bcc:/m);
  });

  it('asks for one access token and reuses it', async () => {
    await sendMail(mail);
    await sendMail(mail);

    expect(sends()).toHaveLength(2);
    expect(calls.filter((c) => c.url.endsWith('/token'))).toHaveLength(1);
  });

  it('reports a refusal from Google', async () => {
    refusal = json({ error: { message: 'Daily limit exceeded' } }, 429);
    await expect(sendMail(mail)).rejects.toThrow('Daily limit exceeded');
  });

  it('is skipped until the refresh token is filled in', async () => {
    process.env.GMAIL_REFRESH_TOKEN = '';
    await sendMail(mail);

    expect(calls).toHaveLength(0);
    expect(smtpSend).toHaveBeenCalled();
  });
});
