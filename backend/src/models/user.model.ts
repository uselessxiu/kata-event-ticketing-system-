import { eq, sql, SQL } from 'drizzle-orm';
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
  accountId?: number; // users and organizers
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

// Separate ranges, so organizers count 2371, 2372, ... and no user can ever share a number with one.
const FIRST_ACCOUNT_ID = { organizer: 2371, customer: 100001 };

/** The next unused number for this kind of account. Call it and insert with no `await` in between. */
export const nextAccountId = (role: keyof typeof FIRST_ACCOUNT_ID): number => {
  const { highest } = db
    .select({ highest: sql<number | null>`max(${users.accountId})` })
    .from(users)
    .where(eq(users.role, role))
    .get()!;
  return highest === null ? FIRST_ACCOUNT_ID[role] : highest + 1;
};
