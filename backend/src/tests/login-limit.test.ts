import request from 'supertest';
import app from '../app';
import { resetLoginLimiter } from '../middleware/login-limit.middleware';

const PASSWORD = 'Password123!';
const register = (email: string) =>
  request(app).post('/api/auth/register').send({ name: 'Dana', email, password: PASSWORD });
const login = (email: string, password = 'wrong-password') =>
  request(app).post('/api/auth/login').send({ email, password });

const failTimes = async (times: number, email: string) => {
  for (let i = 0; i < times; i++) expect((await login(email)).status).toBe(401);
};

// Fresh accounts for every test, so they don't affect each other.
let round = 0;
let dana: string;
let eli: string;

beforeEach(async () => {
  resetLoginLimiter();
  round += 1;
  dana = `dana${round}@example.test`;
  eli = `eli${round}@example.test`;
  await register(dana);
  await register(eli);
});
afterEach(() => jest.restoreAllMocks());

describe('login attempts', () => {
  it('allows 5 wrong passwords for an account, then answers 429 with when to retry', async () => {
    await failTimes(5, dana);

    const res = await login(dana);

    expect(res.status).toBe(429);
    expect(res.body.message).toMatch(/too many/i);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('refuses even the right password while blocked, however the email is typed', async () => {
    await failTimes(5, dana);
    expect((await login(`  ${dana.toUpperCase()} `, PASSWORD)).status).toBe(429);
  });

  it('does not block other accounts', async () => {
    await failTimes(5, dana);
    expect((await login(eli, PASSWORD)).status).toBe(200);
  });

  it('forgets earlier mistakes after a successful login', async () => {
    await failTimes(4, dana);
    expect((await login(dana, PASSWORD)).status).toBe(200);
    await failTimes(5, dana);
  });

  it('never counts successful logins', async () => {
    for (let i = 0; i < 25; i++) expect((await login(dana, PASSWORD)).status).toBe(200);
  });

  it('counts attempts sent at the same time', async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => login(dana)));
    expect(results.filter((r) => r.status === 401)).toHaveLength(5);
    expect(results.filter((r) => r.status === 429)).toHaveLength(7);
  });

  it('blocks one address that tries many accounts after 20 failures', async () => {
    for (let i = 0; i < 20; i++) expect((await login(`guess${i}@example.test`)).status).toBe(401);
    expect((await login(eli, PASSWORD)).status).toBe(429);
  });

  it('cannot be dodged by claiming another address in X-Forwarded-For', async () => {
    await failTimes(5, dana);
    const res = await login(dana).set('X-Forwarded-For', '203.0.113.9');
    expect(res.status).toBe(429);
  });

  it('allows attempts again after 15 minutes', async () => {
    await failTimes(5, dana);
    const later = Date.now() + 15 * 60 * 1000 + 1000;
    jest.spyOn(Date, 'now').mockReturnValue(later);

    expect((await login(dana, PASSWORD)).status).toBe(200);
  });
});
