import { tokenFor } from './helpers/tokens';
import { as, createEvent } from './helpers/api';

const admin = as(tokenFor('admin'));
const alice = as(tokenFor('customer', undefined, 'ticket-alice'));
const bob = as(tokenFor('customer', undefined, 'ticket-bob'));

const book = async (quantity = 2, event: object = {}) => {
  const eventId = await createEvent(event);
  const { id } = (await alice.post('/api/bookings', { eventId, quantity })).body;
  return { id: id as string, eventId };
};
const pay = (bookingId: string) =>
  alice.post('/api/payments', { bookingId, method: 'card', token: 'tok_visa' });
const tickets = async (bookingId: string): Promise<{ code: string; seats: number; checkedInAt?: string }[]> =>
  (await alice.get(`/api/bookings/${bookingId}/tickets`)).body;
const checkIn = (code: string, eventId?: string) => admin.post('/api/admin/check-in', { code, eventId });
const paidBooking = async () => {
  const booking = await book();
  await pay(booking.id);
  return { ...booking, codes: (await tickets(booking.id)).map((t) => t.code) };
};

describe('tickets', () => {
  it('are a single code covering every seat of the booking, once paid', async () => {
    const { id, codes } = await paidBooking();
    expect(codes).toHaveLength(1);
    expect(codes[0]).toMatch(/^TKT-[0-9A-Z]{5}-[0-9A-Z]{5}$/);
    expect((await tickets(id))[0].seats).toBe(2);
  });

  it('stay the same each time they are shown', async () => {
    const { id, codes } = await paidBooking();
    expect((await tickets(id)).map((t) => t.code)).toEqual(codes);
  });

  it('are issued for free bookings too', async () => {
    const { id } = await book(1, { price: 0 });
    expect(await tickets(id)).toHaveLength(1);
  });

  it('do not exist before payment', async () => {
    const { id } = await book();
    expect((await alice.get(`/api/bookings/${id}/tickets`)).status).toBe(409);
  });

  it('are private to the person who booked', async () => {
    const { id } = await paidBooking();
    expect((await bob.get(`/api/bookings/${id}/tickets`)).status).toBe(404);
  });
});

describe('check-in', () => {
  it('admits the whole booking and says whose it is', async () => {
    const { codes, eventId } = await paidBooking();

    const res = await checkIn(` ${codes[0].toLowerCase()} `, eventId);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      code: codes[0],
      seats: 2,
      eventTitle: 'Rock Night',
      eventNumber: expect.any(Number),
      checkedInAt: expect.any(String),
    });
  });

  it('admits a code only once', async () => {
    const { id, codes } = await paidBooking();
    await checkIn(codes[0]);

    const again = await checkIn(codes[0]);

    expect(again.status).toBe(409);
    expect(again.body.message).toMatch(/already/i);
    expect((await tickets(id))[0].checkedInAt).toEqual(expect.any(String));
  });

  it('counts every seat of the booking as arrived', async () => {
    const { codes, eventId } = await paidBooking();
    await checkIn(codes[0]);

    const bookings = (await admin.get(`/api/admin/bookings?eventId=${eventId}`)).body;
    expect(bookings[0].checkedIn).toBe(2);
  });

  it('rejects an unknown ID', async () => {
    expect((await checkIn('TKT-00000-00000')).status).toBe(404);
  });

  it('rejects a ticket for another event', async () => {
    const { codes } = await paidBooking();
    expect((await checkIn(codes[0], await createEvent())).status).toBe(409);
  });

  it('rejects a ticket from a cancelled booking', async () => {
    const { id, codes } = await paidBooking();
    await alice.post(`/api/bookings/${id}/cancel`);
    expect((await checkIn(codes[0])).status).toBe(409);
  });

  it('is not open to customers', async () => {
    const { codes } = await paidBooking();
    expect((await alice.post('/api/admin/check-in', { code: codes[0] })).status).toBe(403);
    expect((await alice.post('/api/organizer/check-in', { code: codes[0] })).status).toBe(403);
  });

  it('stops the customer cancelling afterwards for a refund', async () => {
    const { id, codes } = await paidBooking();
    await checkIn(codes[0]);

    expect((await alice.post(`/api/bookings/${id}/cancel`)).status).toBe(409);
    expect((await alice.get(`/api/bookings/${id}`)).body.canCancel).toBe(false);
  });
});

describe('check-in by organizers', () => {
  const organizer = as(tokenFor('organizer', undefined, 'door-organizer'));
  const rival = as(tokenFor('organizer', undefined, 'door-rival'));

  const soldByOrganizer = async () => {
    const eventId = (
      await organizer.post('/api/events', {
        title: 'Own Show',
        location: 'Pune',
        category: 'concert',
        date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        price: 100,
        capacity: 10,
      })
    ).body.id;
    const { id } = (await alice.post('/api/bookings', { eventId, quantity: 3 })).body;
    await pay(id);
    return (await tickets(id))[0].code;
  };

  it('lets an organizer check in their own event', async () => {
    const res = await organizer.post('/api/organizer/check-in', { code: await soldByOrganizer() });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ seats: 3, eventTitle: 'Own Show' });
  });

  it('hides tickets of other people\'s events, and leaves them unused', async () => {
    const code = await soldByOrganizer();
    const { codes: adminCodes } = await paidBooking();

    expect((await rival.post('/api/organizer/check-in', { code })).status).toBe(404);
    expect((await organizer.post('/api/organizer/check-in', { code: adminCodes[0] })).status).toBe(404);
    expect((await organizer.post('/api/organizer/check-in', { code })).status).toBe(200);
  });

  it('needs a ticket ID', async () => {
    expect((await organizer.post('/api/organizer/check-in', {})).status).toBe(400);
  });
});
