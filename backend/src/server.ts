import app from './app';
import { env } from './config/env';
import { seedAdmin } from './services/auth.service';

const start = async (): Promise<void> => {
  await seedAdmin(env.adminEmail, env.adminPassword);
  app.listen(env.port, () => {
    console.log(`Server listening on port ${env.port} (${env.nodeEnv})`);
  });
};

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
