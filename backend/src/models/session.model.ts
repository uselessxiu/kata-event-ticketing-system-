import { eq, lte } from 'drizzle-orm';
import { db } from '../db';
import { revokedTokens } from '../db/schema';

export const revokeToken = (tokenHash: string, expiresAt: Date): void => {
  // Expired tokens are refused anyway, so their entries can go.
  db.delete(revokedTokens).where(lte(revokedTokens.expiresAt, new Date().toISOString())).run();
  db.insert(revokedTokens).values({ tokenHash, expiresAt: expiresAt.toISOString() }).onConflictDoNothing().run();
};

export const isRevoked = (tokenHash: string): boolean =>
  !!db.select().from(revokedTokens).where(eq(revokedTokens.tokenHash, tokenHash)).get();
