import cors from 'cors';
import express, { Express, Request, Response } from 'express';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './middleware';
import apiRouter from './routes';

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());

app.get('/health', (_req: Request, res: Response) => {
  res.status_200().json({ status: 'ok' });
});

app.use('/api', apiRouter);

// Must be registered last.
app.use(notFoundHandler);
app.use(errorHandler);

export default app;