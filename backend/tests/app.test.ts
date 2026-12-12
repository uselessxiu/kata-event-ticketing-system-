import request from 'supertest';
import { createApp } from '../src/app';

const app = createApp();

describe('app', () => {
  it('GET /health returns ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('returns a JSON 404 for unknown routes', async () => {
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ status: 'error', message: 'Route not found: GET /nope' });
  });

  it('returns 404 from the empty bookings router', async () => {
    const res = await request(app).get('/api/bookings');
    expect(res.status).toBe(404);
  });

  it('returns 400 for malformed JSON bodies', async () => {
    const res = await request(app)
      .post('/api/auth')
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.status).toBe('error');
  });
});
