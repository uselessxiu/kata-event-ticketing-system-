import cors from 'cors';
import express, { Express, Request, Response } from 'express';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './middleware';
import apiRouter from './routes';

// Built by a factory so tests can create isolated apps; the default export is a shared instance.
export const createApp = (): Express => {
  const app = express();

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
