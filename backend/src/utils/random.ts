import { createHash, randomBytes } from 'node:crypto';

export const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

/** An unguessable value for email links. */
export const randomToken = (): string => randomBytes(32).toString('base64url');

// No I, L, O or U, so a code read out or typed by hand isn't mistaken.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export const ticketCode = (): string => {
  const chars = [...randomBytes(10)].map((byte) => ALPHABET[byte % ALPHABET.length]).join('');
  return `TKT-${chars.slice(0, 5)}-${chars.slice(5)}`;
};
