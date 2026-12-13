import request from 'supertest';
import app from '../app';
import { as, createEvent } from './helpers/api';
import { tokenFor } from './helpers/tokens';

const admin = as(tokenFor('admin'));
const customer = as(tokenFor('customer', undefined, 'event-id-customer'));

const show = async (id: string) => (await request(app).get(`/api/events/${id}`)).body;
const numberOf = async (overrides: object = {}): Promise<number> => (await show(await createEvent(overrides))).eventNumber;
const remove = (id: string) =>
  request(app).delete(`/api/events/${id}`).set('Authorization', `Bearer ${tokenFor('admin')}`);

describe('event ID', () => {
  it('starts at 1001 and goes up by one', async () => {
    expect(await numberOf()).toBe(1001);
    expect(await numberOf()).toBe(1002);
  });

  it('is never given out again, even after the event is deleted', async () => {
    const id = await createEvent();
    const { eventNumber } = await show(id);
    await remove(id);

    expect(await numberOf()).toBe(eventNumber + 1);
  });

  it('cannot be chosen or changed', async () => {
    const first = await numberOf();
    const id = await createEvent({ eventNumber: first });
    expect((await show(id)).eventNumber).toBe(first + 1);

    await admin.patch(`/api/events/${id}`, { title: 'Renamed', eventNumber: first });
    expect((await show(id)).eventNumber).toBe(first + 1);
  });

  it('is shown in listings and on the booking', async () => {
    const eventId = await createEvent();
    const { eventNumber } = await show(eventId);
    const booking = (await customer.post('/api/bookings', { eventId, quantity: 1 })).body;

    const listed = (await request(app).get('/api/events')).body.find((e: { id: string }) => e.id === eventId);
    expect(eventNumber).toEqual(expect.any(Number));
    expect(listed.eventNumber).toBe(eventNumber);
    expect((await customer.get(`/api/bookings/${booking.id}`)).body.event.eventNumber).toBe(eventNumber);
  });
});
