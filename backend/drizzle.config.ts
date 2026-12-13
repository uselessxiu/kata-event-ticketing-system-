import { defineConfig } from 'drizzle-kit';

// Used by `npm run db:generate` to turn schema changes into SQL migrations. The server applies them.
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './drizzle',
});
