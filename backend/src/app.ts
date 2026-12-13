import cors from 'cors';
import express, { Express, Request, Response } from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware';
import apiRouter from './routes';

// Built by a factory so tests can create isolated apps; the default export is a shared instance.
export const createApp = (): Express => {
  const app = express();

  // Behind a proxy, every visitor would otherwise share the proxy's address (and its login limit).
  app.set('trust proxy', env.trustProxy);

  app.use(helmet());
  app.use(cors());
  // The untouched bytes are kept because webhook signatures are computed over them.
  app.use(express.json({ verify: (req, _res, buf) => void ((req as unknown as Request).rawBody = buf) }));

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api', apiRouter);

  // Must be registered last.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

export default createApp();
