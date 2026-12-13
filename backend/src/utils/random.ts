import { createHash, randomBytes } from 'node:crypto';

export const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

/** An unguessable value for email links. */
export const randomToken = (): string => randomBytes(32).toString('base64url');
