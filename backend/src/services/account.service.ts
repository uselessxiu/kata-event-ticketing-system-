import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { transaction } from '../db';
import { AppError } from '../errors/AppError';
import * as tokens from '../models/email-token.model';
import { findUserByEmail, findUserById, updateUser, User } from '../models/user.model';
import { randomToken, sha256 } from '../utils/random';
import * as mailer from './mailer';
import { BCRYPT_ROUNDS, PublicUser, toPublicUser } from './auth.service';

const LIFETIME_MINUTES: Record<tokens.EmailPurpose, number> = { verify: 24 * 60, reset: 30 };

const createLink = (user: User, purpose: tokens.EmailPurpose, page: string): string => {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + LIFETIME_MINUTES[purpose] * 60_000);
  tokens.saveEmailToken(sha256(token), user.id, purpose, expiresAt);
  return `${env.appUrl}/${page}?token=${token}`;
};

/** Not awaited by callers: a slow or broken mail server must not slow or fail the request. */
const send = (to: string, subject: string, text: string): void => {
  mailer.sendMail({ to, subject, text }).catch((err: Error) => console.error(`Email not sent: ${err.message}`));
};

export const sendVerification = (user: User): void => {
  const link = createLink(user, 'verify', 'verify-email');
  send(user.email, 'Confirm your email address', `Open this link to confirm your email address:\n${link}\n\nIt works for 24 hours.`);
};

export const resendVerification = (userId: string): void => {
  const user = findUserById(userId);
  if (!user) throw new AppError('Account not found', 404);
  if (user.emailVerified) throw new AppError('Your email address is already confirmed', 409);
  sendVerification(user);
};

/** Says nothing about whether the account exists. */
export const requestPasswordReset = (email: string): void => {
  const user = findUserByEmail(email.trim());
  if (!user) return;
  const link = createLink(user, 'reset', 'reset-password');
  send(user.email, 'Reset your password', `Open this link to choose a new password:\n${link}\n\nIt works for 30 minutes. If you didn't ask for this, ignore this email.`);
};

const INVALID_LINK = 'This link is invalid or has expired. Ask for a new one.';

const ownerOf = (token: string, purpose: tokens.EmailPurpose): User => {
  const found = tokens.findEmailToken(sha256(token), purpose);
  const user = found && Date.parse(found.expiresAt) > Date.now() ? findUserById(found.userId) : undefined;
  if (!user) throw new AppError(INVALID_LINK, 400);
  return user;
};

export const verifyEmail = (token: string): PublicUser => {
  const user = ownerOf(token, 'verify');
  return transaction(() => {
    tokens.deleteEmailTokens(user.id, 'verify');
    return toPublicUser(updateUser({ ...user, emailVerified: true }));
  });
};

/** Sets a new password and logs the account out everywhere. */
export const resetPassword = async (token: string, password: string): Promise<void> => {
  ownerOf(token, 'reset'); // fail before the slow hash
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = ownerOf(token, 'reset'); // again: it may have been used while hashing

  transaction(() => {
    tokens.deleteEmailTokens(user.id, 'reset');
    // Following the link proves the address is theirs.
    updateUser({ ...user, passwordHash, emailVerified: true, tokenVersion: (user.tokenVersion ?? 0) + 1 });
  });
};
