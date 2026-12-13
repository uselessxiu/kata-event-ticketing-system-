import { sendMail } from '../services/mailer';

const send = jest.fn();
const construct = jest.fn();
jest.mock('resend', () => ({
  Resend: jest.fn((key) => {
    construct(key);
    return { emails: { send } };
  }),
}));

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
const accepted = { data: { id: 'email-1' }, error: null };
const refused = (statusCode: number | null, message = 'refused') => ({ data: null, error: { name: 'error', message, statusCode } });

beforeEach(() => {
  send.mockReset().mockResolvedValue(accepted);
  construct.mockClear();
  smtpSend.mockReset().mockResolvedValue({});
  transport.mockClear();
  process.env.SMTP_HOST = '';
  process.env.RESEND_API_KEY = 'test-key';
  process.env.MAIL_FROM = '';
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => {
  process.env = original;
});

describe('sending email with Resend', () => {
  it('sends from the Resend test sender unless MAIL_FROM is set', async () => {
    await sendMail(mail);

    expect(construct).toHaveBeenCalledWith('test-key');
    expect(send).toHaveBeenCalledWith(
      { from: 'Event Tickets <onboarding@resend.dev>', ...mail },
      { idempotencyKey: expect.any(String) },
    );
  });

  it('uses MAIL_FROM when set', async () => {
    process.env.MAIL_FROM = 'Tickets <hello@example.com>';
    await sendMail(mail);
    expect(send.mock.calls[0][0].from).toBe('Tickets <hello@example.com>');
  });

  it('logs the email ID but not the address', async () => {
    await sendMail(mail);
    expect(console.log).toHaveBeenCalledWith('Email sent: email-1');
  });

  it('reports a refusal, which the SDK returns instead of throwing', async () => {
    send.mockResolvedValue(refused(403, 'You can only send to your own address'));
    await expect(sendMail(mail)).rejects.toThrow('your own address');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each([429, 500, null])('tries again after %p, with the same idempotency key', async (status) => {
    send.mockResolvedValueOnce(refused(status)).mockResolvedValueOnce(accepted);
    await sendMail(mail);

    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][1]).toEqual(send.mock.calls[0][1]);
  });

  it('gives up after three attempts', async () => {
    send.mockResolvedValue(refused(500, 'down'));
    await expect(sendMail(mail)).rejects.toThrow('down');
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('sends nothing without a key', async () => {
    process.env.RESEND_API_KEY = '';
    await sendMail(mail);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('sending email through Gmail (SMTP)', () => {
  beforeEach(() => {
    Object.assign(process.env, {
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: '587',
      SMTP_USER: 'app@gmail.com',
      SMTP_PASSWORD: 'app-password',
    });
  });

  it('is used instead of Resend when configured, and can reach any address', async () => {
    await sendMail(mail);

    expect(transport).toHaveBeenCalledWith({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      auth: { user: 'app@gmail.com', pass: 'app-password' },
    });
    expect(smtpSend).toHaveBeenCalledWith({ from: 'app@gmail.com', ...mail });
    expect(send).not.toHaveBeenCalled();
  });

  it('is skipped until the password has been filled in', async () => {
    process.env.SMTP_PASSWORD = '';
    await sendMail(mail);

    expect(smtpSend).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalled(); // the Resend key still works
  });

  it('passes on a refusal', async () => {
    smtpSend.mockRejectedValueOnce(new Error('Invalid login'));
    await expect(sendMail(mail)).rejects.toThrow('Invalid login');
  });
});
