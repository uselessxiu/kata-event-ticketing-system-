import { mkdirSync } from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { env } from '../config/env';

// The same relative position from src/db and from the built dist/db.
const BACKEND_ROOT = path.resolve(__dirname, '../..');

const open = (location: string) => {
  if (location === ':memory:') return new Database(location);
  // Relative to the backend folder, so the data doesn't move with the directory you start from.
  const file = path.resolve(BACKEND_ROOT, location);
  mkdirSync(path.dirname(file), { recursive: true });
  const database = new Database(file);
  database.pragma('journal_mode = WAL'); // readers don't block the writer, and crashes don't corrupt
  return database;
};

const sqlite = open(env.databaseFile);

/**
 * better-sqlite3 is synchronous, so a check followed by a write (e.g. "are there seats left?")
 * cannot be interleaved by another request in this process.
 */
export const db = drizzle(sqlite);

// Creates or upgrades the tables before anything queries them.
migrate(db, { migrationsFolder: path.join(BACKEND_ROOT, 'drizzle') });

/** All the writes in `work` happen, or none do. `work` must be synchronous. */
export const transaction = <T>(work: () => T): T => sqlite.transaction(work)();

export const closeDatabase = (): void => {
  sqlite.close();
};
