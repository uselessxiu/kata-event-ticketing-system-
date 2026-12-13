// `npm run db:migrate` (after `npm run build`): creates the SQLite file and brings its tables up to
// date. An existing database is copied aside first if there is anything to apply.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { env } from '../config/env';

const BACKEND_ROOT = path.resolve(__dirname, '../..');

const backUpIfChanging = (file: string): void => {
  if (!existsSync(file)) return;
  const journal = JSON.parse(readFileSync(path.join(BACKEND_ROOT, 'drizzle/meta/_journal.json'), 'utf8'));
  const database = new Database(file);
  try {
    const known = database.prepare("select 1 from sqlite_master where name = '__drizzle_migrations'").get();
    const applied = known ? (database.prepare('select count(*) from __drizzle_migrations').pluck().get() as number) : 0;
    if (applied >= journal.entries.length) return;

    const backup = `${file}.backup-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    database.prepare('vacuum into ?').run(backup); // a consistent copy, including recent writes
    console.log(`Backed up the database to ${backup}`);
  } finally {
    database.close();
  }
};

const run = async (): Promise<void> => {
  if (env.databaseFile !== ':memory:') backUpIfChanging(path.resolve(BACKEND_ROOT, env.databaseFile));
  const { closeDatabase } = await import('../db'); // opening the database applies the migrations
  closeDatabase();
  console.log(`Database is up to date: ${env.databaseFile}`);
};

run().catch((err: Error) => {
  console.error(`Migration failed: ${err.message}`);
  process.exitCode = 1;
});
