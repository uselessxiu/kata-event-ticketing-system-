import request from 'supertest';
import app from '../app';
import { anonymous, as } from './helpers/api';

const PASSWORD = 'Password123!';
let round = 0;
let email: string;
let token: string;

beforeEach(async () => {
  email = `sess${++round}@example.test`;
  token = (await anonymous('/api/auth/register', { name: 'Sam', email, password: PASSWORD })).body.token;
});
const login = async () => (await anonymous('/api/auth/login', { email, password: PASSWORD })).body.token as string;

describe('logging out', () => {
  it('requires a session', async () => {
    expect((await request(app).post('/api/auth/logout')).status).toBe(401);
  });

  it('makes the token useless', async () => {
    expect((await as(token).post('/api/auth/logout')).status).toBe(204);
    expect((await as(token).get('/api/auth/me')).status).toBe(401);
    expect((await as(token).get('/api/bookings')).status).toBe(401);
  });

  it('leaves other sessions of the same account alone', async () => {
    const other = await login();
    await as(token).post('/api/auth/logout');
    expect((await as(other).get('/api/auth/me')).status).toBe(200);
  });

  it('can be followed by a new login', async () => {
    await as(token).post('/api/auth/logout');
    expect((await as(await login()).get('/api/auth/me')).status).toBe(200);
  });
});
