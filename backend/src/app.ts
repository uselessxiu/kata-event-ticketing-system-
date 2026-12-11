import cors from 'cors';
import express, { Express, Request, Response } from 'express';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './middleware';
import apiRouter from './routes';

// App is built separately from server.ts so tests can import it without binding a port.
export const createApp = (): Express => {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api', apiRouter);

  // Must be registered last.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
