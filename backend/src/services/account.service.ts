import bcrypt from 'bcryptjs';
import { createHmac } from 'node:crypto';
import { env } from '../config/env';
import { transaction } from '../db';
import { AppError } from '../errors/AppError';
import * as tokens from '../models/email-token.model';
import { findUserByEmail, findUserById, updateUser, User } from '../models/user.model';
import { randomToken, sha256, verificationCode } from '../utils/random';
import * as mailer from './mailer';
import { BCRYPT_ROUNDS, PublicUser, toPublicUser } from './auth.service';

const LIFETIME_MINUTES: Record<tokens.EmailPurpose, number> = { verify: 10, reset: 30 };
const MAX_CODE_ATTEMPTS = 5;

const expiryOf = (purpose: tokens.EmailPurpose) => new Date(Date.now() + LIFETIME_MINUTES[purpose] * 60_000);

const createResetLink = (user: User): string => {
  const token = randomToken();
  tokens.saveEmailToken(sha256(token), user.id, 'reset', expiryOf('reset'));
  return `${env.appUrl}/reset-password?token=${token}`;
};

// Keyed with a server secret: a short code's plain hash could be guessed from a copy of the database.
const hashCode = (userId: string, code: string) => createHmac('sha256', env.jwtSecret).update(`${userId}:${code}`).digest('hex');

/** Not awaited by callers: a slow or broken mail server must not slow or fail the request. */
const send = (to: string, subject: string, text: string): void => {
  mailer.sendMail({ to, subject, text }).catch((err: Error) => console.error(`Email not sent: ${err.message}`));
};

/** Emails a new code, which replaces any earlier one. */
export const sendVerification = (user: User): void => {
  const code = verificationCode();
  tokens.deleteEmailTokens(user.id, 'verify');
  tokens.saveEmailToken(hashCode(user.id, code), user.id, 'verify', expiryOf('verify'));
  send(
    user.email,
    `${code} is your confirmation code`,
    `Your confirmation code is ${code}\n\nType it into Event Tickets to confirm your email address. It works for 10 minutes.`,
  );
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
  const link = createResetLink(user);
  send(user.email, 'Reset your password', `Open this link to choose a new password:\n${link}\n\nIt works for 30 minutes. If you didn't ask for this, ignore this email.`);
};

const INVALID_LINK = 'This link is invalid or has expired. Ask for a new one.';

const ownerOf = (token: string, purpose: tokens.EmailPurpose): User => {
  const found = tokens.findEmailToken(sha256(token), purpose);
  const user = found && Date.parse(found.expiresAt) > Date.now() ? findUserById(found.userId) : undefined;
  if (!user) throw new AppError(INVALID_LINK, 400);
  return user;
};

const NEW_CODE = 'Ask for a new code.';

/** Checks the code typed by the logged-in user. A code allows only a few guesses. */
export const verifyEmail = (userId: string, code: string): PublicUser => {
  const user = findUserById(userId);
  if (!user) throw new AppError('Account not found', 404);
  if (user.emailVerified) return toPublicUser(user);

  const sent = tokens.findUserEmailToken(user.id, 'verify');
  if (!sent || Date.parse(sent.expiresAt) <= Date.now()) throw new AppError(`That code has expired. ${NEW_CODE}`, 400);

  if (hashCode(user.id, code) !== sent.tokenHash) {
    const attempts = (sent.attempts ?? 0) + 1;
    const left = MAX_CODE_ATTEMPTS - attempts;
    if (left <= 0) {
      tokens.deleteEmailTokens(user.id, 'verify');
      throw new AppError(`Too many wrong tries. ${NEW_CODE}`, 400);
    }
    tokens.setAttempts(sent.tokenHash, attempts);
    throw new AppError(`That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.`, 400);
  }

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
