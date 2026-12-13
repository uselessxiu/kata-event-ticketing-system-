// `npm run db:migrate`: creates the SQLite file and brings its tables up to date.
// (The server does the same on start; this is for doing it ahead of time.)
import { env } from '../config/env';
import { closeDatabase } from '../db'; // opening the database applies the migrations

closeDatabase();
console.log(`Database is up to date: ${env.databaseFile}`);
