// `npm run db:seed`: creates the administrator from ADMIN_EMAIL and ADMIN_PASSWORD in .env.
// Safe to run again: an existing account is never changed.
import { env } from '../config/env';
import { closeDatabase } from '../db';
import { findUserByEmail } from '../models/user.model';
import { seedAdmin } from '../services/auth.service';

const run = async (): Promise<void> => {
  const { adminEmail, adminPassword } = env;
  if (!adminEmail || !adminPassword) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env first');

  const email = adminEmail.trim().toLowerCase();
  const existing = findUserByEmail(email);
  if (existing && existing.role !== 'admin') {
    throw new Error(`ADMIN_EMAIL already belongs to a ${existing.role} account. Use a different email.`);
  }

  await seedAdmin(adminEmail, adminPassword);
  console.log(existing ? 'Admin account already exists; left unchanged.' : 'Admin account created from .env.');
};

run()
  .catch((err: Error) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(closeDatabase);
