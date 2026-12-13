import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../app';
import { env } from '../config/env';
import { bearer, tokenFor } from './helpers/tokens';

const CLAIMS = { sub: 'user-1', role: 'customer' };
const OPTIONS: jwt.SignOptions = { expiresIn: '1h', issuer: 'event-ticketing-api', audience: 'event-ticketing-app' };

/** Any route that only needs a logged-in user. */
const call = (authorization: string) => request(app).get('/api/bookings').set('Authorization', authorization);
const sign = (claims: object, options: jwt.SignOptions = OPTIONS, secret = env.jwtSecret) =>
  bearer(jwt.sign(claims, secret, options));

describe('signing', () => {
  it('issues tokens with all the expected claims, from register and login', async () => {
    const credentials = { name: 'Dana', email: 'dana@example.test', password: 'Password123!' };
    const registered = await request(app).post('/api/auth/register').send(credentials);
    const loggedIn = await request(app).post('/api/auth/login').send(credentials);

    for (const res of [registered, loggedIn]) {
      const { header, payload } = jwt.decode(res.body.token, { complete: true })!;
      expect(header.alg).toBe('HS256');
      expect(payload).toEqual({
        sub: res.body.user.id,
        role: 'customer',
        ver: 0,
        jti: expect.any(String),
        iss: 'event-ticketing-api',
        aud: 'event-ticketing-app',
        iat: expect.any(Number),
        exp: expect.any(Number),
      });
      expect((await call(bearer(res.body.token))).status).toBe(200);
    }
  });
});

describe('verification', () => {
  it('accepts a correct token', async () => {
    expect((await call(sign(CLAIMS))).status).toBe(200);
  });

  it.each([
    ['no issuer', sign(CLAIMS, { expiresIn: '1h', audience: 'event-ticketing-app' })],
    ['another issuer', sign(CLAIMS, { ...OPTIONS, issuer: 'someone-else' })],
    ['no audience', sign(CLAIMS, { expiresIn: '1h', issuer: 'event-ticketing-api' })],
    ['another audience', sign(CLAIMS, { ...OPTIONS, audience: 'another-app' })],
    ['no expiry', sign(CLAIMS, { issuer: 'event-ticketing-api', audience: 'event-ticketing-app' })],
    ['no issued-at time', sign(CLAIMS, { ...OPTIONS, noTimestamp: true })],
    ['an empty subject', sign({ ...CLAIMS, sub: '' })],
    ['no subject', sign({ role: 'customer' })],
    ['an unknown role', sign({ ...CLAIMS, role: 'superuser' })],
    ['a passed expiry', sign(CLAIMS, { ...OPTIONS, expiresIn: -10 })],
    ['a start time in the future', sign(CLAIMS, { ...OPTIONS, notBefore: 3600 })],
    ['another secret', sign(CLAIMS, OPTIONS, 'not-the-secret')],
    ['another algorithm', sign(CLAIMS, { ...OPTIONS, algorithm: 'HS512' })],
    ['no signature', bearer(jwt.sign(CLAIMS, '', { ...OPTIONS, algorithm: 'none' }))],
    ['extra text after it', `${sign(CLAIMS)} extra`],
  ])('rejects a token with %s', async (_label, authorization) => {
    expect((await call(authorization)).status).toBe(401);
  });
});

describe('the signing secret in production', () => {
  const load = (secret: string) => {
    const previous = { ...process.env };
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = secret;
    try {
      jest.isolateModules(() => require('../config/env'));
    } finally {
      process.env = previous;
    }
  };

  it.each(['', 'change-me', 'short-secret'])('refuses to start with "%s"', (secret) => {
    expect(() => load(secret)).toThrow(/JWT_SECRET/);
  });

  it('starts with a long random one', () => {
    expect(() => load('a'.repeat(32))).not.toThrow();
  });
});

describe('every private route', () => {
  const id = '00000000-0000-4000-8000-000000000000';
  const signedIn = [
    ['get', '/api/auth/me'],
    ['patch', '/api/auth/me'],
    ['get', '/api/bookings'],
    ['post', '/api/bookings'],
    ['get', `/api/bookings/${id}`],
    ['post', `/api/bookings/${id}/cancel`],
    ['get', '/api/payments'],
    ['post', '/api/payments'],
    ['get', '/api/payments/config'],
    ['get', `/api/payments/${id}`],
    ['post', '/api/payments/razorpay/order'],
    ['post', '/api/payments/razorpay/verify'],
    ['get', '/api/refunds'],
    ['get', `/api/refunds/${id}`],
  ] as const;
  const adminOnly = [
    ['post', '/api/events'],
    ['patch', `/api/events/${id}`],
    ['post', '/api/refunds'],
    ['get', '/api/admin/stats'],
    ['get', '/api/admin/events'],
    ['get', '/api/admin/bookings'],
  ] as const;

  it.each([...signedIn, ...adminOnly])('%s %s needs a token', async (method, path) => {
    expect((await request(app)[method](path)).status).toBe(401);
  });

  it.each(adminOnly)('%s %s needs the admin role', async (method, path) => {
    const res = await request(app)[method](path).set('Authorization', bearer(tokenFor('customer')));
    expect(res.status).toBe(403);
  });
});
