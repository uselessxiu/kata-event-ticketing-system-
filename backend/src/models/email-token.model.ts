import { and, eq, lte } from 'drizzle-orm';
import { db } from '../db';
import { emailTokens } from '../db/schema';

export type EmailPurpose = 'verify' | 'reset';

export const saveEmailToken = (tokenHash: string, userId: string, purpose: EmailPurpose, expiresAt: Date): void => {
  db.delete(emailTokens).where(lte(emailTokens.expiresAt, new Date(Date.now()).toISOString())).run();
  db.insert(emailTokens).values({ tokenHash, userId, purpose, expiresAt: expiresAt.toISOString() }).run();
};

export const findEmailToken = (tokenHash: string, purpose: EmailPurpose) =>
  db
    .select()
    .from(emailTokens)
    .where(and(eq(emailTokens.tokenHash, tokenHash), eq(emailTokens.purpose, purpose)))
    .get();

/** Uses up every link of this kind that the user has. */
export const deleteEmailTokens = (userId: string, purpose: EmailPurpose): void => {
  db.delete(emailTokens)
    .where(and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, purpose)))
    .run();
};

export const findUserEmailToken = (userId: string, purpose: EmailPurpose) =>
  db
    .select()
    .from(emailTokens)
    .where(and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, purpose)))
    .get();

export const setAttempts = (tokenHash: string, attempts: number): void => {
  db.update(emailTokens).set({ attempts }).where(eq(emailTokens.tokenHash, tokenHash)).run();
};
