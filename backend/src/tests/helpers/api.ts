import request from 'supertest';
import app from '../../app';
import * as mailer from '../../services/mailer';
import { bearer, tokenFor } from './tokens';

export const as = (token: string) => ({
  get: (path: string) => request(app).get(path).set('Authorization', bearer(token)),
  post: (path: string, body: object = {}) => request(app).post(path).set('Authorization', bearer(token)).send(body),
  put: (path: string, body: object) => request(app).put(path).set('Authorization', bearer(token)).send(body),
  patch: (path: string, body: object) => request(app).patch(path).set('Authorization', bearer(token)).send(body),
});

/** Events are only shown to someone who is logged in. */
export const view = (path: string) => as(tokenFor('customer', undefined, 'viewer')).get(path);

export const anonymous = (path: string, body: object = {}) => request(app).post(path).send(body);

export const createEvent = async (overrides: object = {}): Promise<string> =>
  (
    await as(tokenFor('admin')).post('/api/events', {
      title: 'Rock Night',
      location: 'Pune',
      category: 'concert',
      date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      price: 250,
      capacity: 50,
      ...overrides,
    })
  ).body.id;

/** Every email the app tries to send, instead of sending it. */
export const captureMail = (): mailer.Mail[] => {
  const sent: mailer.Mail[] = [];
  jest.spyOn(mailer, 'sendMail').mockImplementation(async (mail) => void sent.push(mail));
  return sent;
};

export const linkToken = (mail: mailer.Mail | undefined): string => /token=([\w-]+)/.exec(mail?.text ?? '')?.[1] ?? '';
