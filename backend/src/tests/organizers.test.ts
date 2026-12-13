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

  it('is shown beside each name in the list of who booked', async () => {
    const organizer = await confirmed('organizer');
    const id = await publish(organizer.token);
    const customer = await confirmed('customer');
    await as(customer.token).post('/api/bookings', { eventId: id, quantity: 1 });

    const res = await as(organizer.token).get(`/api/organizer/events/${id}/bookings`);
    expect(customer.user.accountId).toEqual(expect.any(Number));
    expect(res.body[0].userAccountId).toBe(customer.user.accountId);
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

describe('publishing events', () => {
  it('lets a confirmed organizer publish an event that is theirs', async () => {
    const organizer = await confirmed('organizer');
    const res = await as(organizer.token).post('/api/events', eventBody({ createdBy: 'someone-else' }));

    expect(res.status).toBe(201);
    expect(res.body.createdBy).toBe(organizer.user.id);
  });

  it('requires the organizer to have confirmed their email', async () => {
    const organizer = await signUp('organizer');
    expect((await as(organizer.token).post('/api/events', eventBody())).status).toBe(403);
  });
});

describe('an organizer sees only their own events', () => {
  it('lists their events, drafts included, with sales', async () => {
    const [mine, other] = [await confirmed('organizer'), await confirmed('organizer')];
    const live = await publish(mine.token, { title: 'Live' });
    const draft = await publish(mine.token, { title: 'Draft', status: 'draft' });
    await publish(other.token);
    await createEvent();
    const customer = await confirmed('customer');
    await as(customer.token).post('/api/bookings', { eventId: live, quantity: 2 });

    const res = await as(mine.token).get('/api/organizer/events');

    expect(res.status).toBe(200);
    expect(res.body.map((e: { id: string }) => e.id).sort()).toEqual([live, draft].sort());
    expect(res.body.find((e: { id: string }) => e.id === live)).toMatchObject({ ticketsBooked: 2, ticketsPaid: 0, revenue: 0 });
  });

  it('opens their own event but not anyone else\'s', async () => {
    const [mine, other] = [await confirmed('organizer'), await confirmed('organizer')];
    const id = await publish(mine.token, { status: 'draft' });

    expect((await as(mine.token).get(`/api/organizer/events/${id}`)).status).toBe(200);
    expect((await as(other.token).get(`/api/organizer/events/${id}`)).status).toBe(404);
    expect((await as(mine.token).get(`/api/organizer/events/${NON_EXISTENT_ID}`)).status).toBe(404);
  });

  it('shows who booked their own event only', async () => {
    const [mine, other] = [await confirmed('organizer'), await confirmed('organizer')];
    const id = await publish(mine.token);
    const customer = await confirmed('customer');
    await as(customer.token).post('/api/bookings', { eventId: id, quantity: 1 });

    const res = await as(mine.token).get(`/api/organizer/events/${id}/bookings`);
    expect(res.body).toEqual([expect.objectContaining({ userEmail: customer.email, quantity: 1 })]);
    expect((await as(other.token).get(`/api/organizer/events/${id}/bookings`)).status).toBe(404);
  });

  it('is closed to everyone but organizers', async () => {
    const customer = await confirmed('customer');
    expect((await as(customer.token).get('/api/organizer/events')).status).toBe(403);
    expect((await request(app).get('/api/organizer/events')).status).toBe(401);
  });

  it('keeps organizers out of the admin area', async () => {
    const organizer = await confirmed('organizer');
    expect((await as(organizer.token).get('/api/admin/events')).status).toBe(403);
  });
});

describe('editing and deleting', () => {
  it('lets an organizer edit their own event', async () => {
    const organizer = await confirmed('organizer');
    const id = await publish(organizer.token);

    const res = await as(organizer.token).patch(`/api/events/${id}`, { title: 'New title' });
    expect(res.status).toBe(200);
    expect(res.body.title).toBe('New title');
  });

  it('does not let them edit or delete another organizer\'s or the admin\'s event', async () => {
    const [mine, other] = [await confirmed('organizer'), await confirmed('organizer')];
    const theirs = await publish(other.token);

    for (const id of [theirs, await createEvent()]) {
      expect((await as(mine.token).patch(`/api/events/${id}`, { title: 'Taken over' })).status).toBe(404);
      expect((await as(mine.token).patch(`/api/events/${id}`, { status: 'cancelled' })).status).toBe(404);
      expect((await remove(mine.token, id)).status).toBe(404);
      expect((await request(app).get(`/api/events/${id}`)).body.title).not.toBe('Taken over');
    }
  });

  it('deletes an event nobody has booked', async () => {
    const organizer = await confirmed('organizer');
    const id = await publish(organizer.token);

    expect((await remove(organizer.token, id)).status).toBe(204);
    expect((await request(app).get(`/api/events/${id}`)).status).toBe(404);
  });

  it('keeps a booked event, which can only be cancelled', async () => {
    const organizer = await confirmed('organizer');
    const id = await publish(organizer.token);
    const customer = await confirmed('customer');
    await as(customer.token).post('/api/bookings', { eventId: id, quantity: 1 });

    expect((await remove(organizer.token, id)).status).toBe(409);
    expect((await as(organizer.token).patch(`/api/events/${id}`, { status: 'cancelled' })).status).toBe(200);
    // The booking still refers to it.
    expect((await remove(organizer.token, id)).status).toBe(409);
  });

  it('lets the admin edit and delete any event', async () => {
    const organizer = await confirmed('organizer');
    const id = await publish(organizer.token);

    expect((await as(tokenFor('admin')).patch(`/api/events/${id}`, { title: 'Moderated' })).status).toBe(200);
    expect((await remove(tokenFor('admin'), id)).status).toBe(204);
  });

  it('refuses customers', async () => {
    const id = await createEvent();
    expect((await remove(tokenFor('customer'), id)).status).toBe(403);
  });
});

describe('buying tickets', () => {
  it('lets a customer see and book events from every organizer', async () => {
    const [a, b] = [await confirmed('organizer'), await confirmed('organizer')];
    const ids = [await publish(a.token), await publish(b.token)];
    const customer = await confirmed('customer');

    const listed = (await request(app).get('/api/events')).body.map((e: { id: string }) => e.id);
    expect(listed).toEqual(expect.arrayContaining(ids));
    for (const eventId of ids) {
      expect((await as(customer.token).post('/api/bookings', { eventId, quantity: 1 })).status).toBe(201);
    }
  });

  it('does not let an organizer buy tickets', async () => {
    const organizer = await confirmed('organizer');
    const eventId = await createEvent();
    expect((await as(organizer.token).post('/api/bookings', { eventId, quantity: 1 })).status).toBe(403);
  });
});
