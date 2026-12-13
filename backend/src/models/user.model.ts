import { eq, SQL } from 'drizzle-orm';
import { db } from '../db';
import { withoutNulls } from '../db/rows';
import { users } from '../db/schema';

export type UserRole = 'customer' | 'organizer' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string; // stored lowercase
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
  emailVerified?: boolean;
  tokenVersion?: number;
}

const findOne = (condition: SQL): User | undefined => {
  const row = db.select().from(users).where(condition).get();
  return row && { ...withoutNulls<typeof row>(row), createdAt: new Date(row.createdAt) } as User;
};

const toRow = (user: User) => ({ ...user, email: user.email.toLowerCase(), createdAt: user.createdAt.toISOString() });

export const findUserByEmail = (email: string): User | undefined => findOne(eq(users.email, email.toLowerCase()));

/** Throws if the email is already taken. */
export const createUser = (user: User): User => {
  db.insert(users).values(toRow(user)).run();
  return user;
};

export const findUserById = (id: string): User | undefined => findOne(eq(users.id, id));

/** Saves changes to an existing user. */
export const updateUser = (user: User): User => {
  db.update(users).set(toRow(user)).where(eq(users.id, user.id)).run();
  return user;
};
