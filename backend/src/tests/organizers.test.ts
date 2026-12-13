import request from 'supertest';
import app from '../app';
import { findUserById, updateUser } from '../models/user.model';
import { anonymous, as, captureMail, createEvent } from './helpers/api';
import { tokenFor } from './helpers/tokens';

const PASSWORD = 'correct-horse';
const NON_EXISTENT_ID = '123e4567-e89b-42d3-a456-426614174000';
let count = 0;

const eventBody = (overrides: object = {}) => ({
  title: 'Jazz Evening',
  location: 'Mumbai',
  date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  price: 300,
  capacity: 20,
  ...overrides,
});

const signUp = async (role: 'customer' | 'organizer', extra: object = {}) => {
  const email = `${role}-${(count += 1)}@example.com`;
  const res = await anonymous('/api/auth/register', { name: `Person ${count}`, email, password: PASSWORD, role, ...extra });
  return { email, token: res.body.token as string, user: res.body.user };
};

/** Signed up and with a confirmed email address. */
const confirmed = async (role: 'customer' | 'organizer') => {
  const account = await signUp(role);
  updateUser({ ...findUserById(account.user.id)!, emailVerified: true });
  return account;
};

const publish = async (token: string, overrides: object = {}): Promise<string> =>
  (await as(token).post('/api/events', eventBody(overrides))).body.id;

const remove = (token: string, id: string) =>
  request(app).delete(`/api/events/${id}`).set('Authorization', `Bearer ${token}`);

beforeAll(() => captureMail());

describe('account ID', () => {
  it('gives each organizer the next number, starting at 2371', async () => {
    expect((await signUp('organizer')).user.accountId).toBe(2371);
    expect((await signUp('organizer')).user.accountId).toBe(2372);
  });

  it('gives each user the next number too, from a range of their own starting at 100001', async () => {
    expect((await signUp('customer')).user.accountId).toBe(100001);
    await signUp('organizer'); // does not use up a user's number
    expect((await signUp('customer')).user.accountId).toBe(100002);
  });

  it.each(['customer', 'organizer'] as const)('cannot be chosen by a %s signing up', async (role) => {
    const first = (await signUp(role)).user.accountId;
    const { user } = await signUp(role, { accountId: first });
    expect(user.accountId).toBe(first + 1);
  });

  it.each(['customer', 'organizer'] as const)('is returned to a %s at login and in the profile', async (role) => {
    const { email, token, user } = await signUp(role);

    const login = await anonymous('/api/auth/login', { email, password: PASSWORD });
    expect(user.accountId).toEqual(expect.any(Number));
    expect(login.body.user.accountId).toBe(user.accountId);
    expect((await as(token).get('/api/auth/me')).body.accountId).toBe(user.accountId);
  });

});

describe('choosing the account type at login', () => {
  const login = (email: string, accountType: unknown, password = PASSWORD) =>
    anonymous('/api/auth/login', { email, password, accountType });

  it.each(['customer', 'organizer'] as const)('lets a %s in with the matching choice', async (role) => {
    const { email } = await signUp(role);
    expect((await login(email, role)).status).toBe(200);
  });

  it('refuses the other choice and says which one to use', async () => {
    const organizer = await signUp('organizer');
    const customer = await signUp('customer');

    const asUser = await login(organizer.email, 'customer');
    expect(asUser.status).toBe(403);
    expect(asUser.body.message).toMatch(/organizer account/i);
    expect(asUser.body).not.toHaveProperty('token');
    expect((await login(customer.email, 'organizer')).status).toBe(403);
  });

  it('does not reveal the account type without the right password', async () => {
    const { email } = await signUp('organizer');
    expect((await login(email, 'customer', 'wrong-password')).status).toBe(401);
  });

  it('rejects an unknown account type', async () => {
    const { email } = await signUp('customer');
    expect((await login(email, 'superuser')).status).toBe(400);
  });
});
