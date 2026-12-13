import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import { UserRole } from '../models/user.model';
import * as accountService from '../services/account.service';
import * as authService from '../services/auth.service';
import { endSession } from '../services/session.service';

// 'admin' is deliberately not self-assignable at registration.
const ALLOWED_ROLES: readonly UserRole[] = ['customer', 'organizer'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

export const register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { name, email, password, role = 'customer' } = req.body ?? {};

    if (!isNonEmptyString(name)) throw new AppError('Name is required', 400);
    if (!isNonEmptyString(email) || !EMAIL_PATTERN.test(email.trim())) {
      throw new AppError('A valid email is required', 400);
    }
    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
      throw new AppError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`, 400);
    }
    if (!ALLOWED_ROLES.includes(role)) {
      throw new AppError(`Role must be one of: ${ALLOWED_ROLES.join(', ')}`, 400);
    }

    const result = await authService.register({ name, email, password, role });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, password, accountType } = req.body ?? {};

    // Malformed credentials are treated the same as wrong ones: 401.
    if (!isNonEmptyString(email) || typeof password !== 'string' || password.length === 0) {
      throw new AppError('Invalid email or password', 401);
    }

    if (accountType !== undefined && !ALLOWED_ROLES.includes(accountType)) {
      throw new AppError(`accountType must be one of: ${ALLOWED_ROLES.join(', ')}`, 400);
    }

    res.status(200).json(await authService.login(email, password, accountType));
  } catch (err) {
    next(err);
  }
};

export const getProfile = (req: Request, res: Response, next: NextFunction): void => {
  try {
    res.status(200).json(authService.getProfile(req.user!.id));
  } catch (err) {
    next(err);
  }
};

export const updateProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { name, currentPassword, newPassword } = req.body ?? {};

    if (name === undefined && newPassword === undefined) throw new AppError('No changes were provided', 400);
    if (name !== undefined && !isNonEmptyString(name)) throw new AppError('Name is required', 400);
    if (newPassword !== undefined) {
      if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
        throw new AppError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`, 400);
      }
      if (typeof currentPassword !== 'string') throw new AppError('Current password is required', 400);
    }

    res.status(200).json(await authService.updateProfile(req.user!.id, { name: name?.trim(), currentPassword, newPassword }));
  } catch (err) {
    next(err);
  }
};

const requireText = (value: unknown, message: string): string => {
  if (!isNonEmptyString(value)) throw new AppError(message, 400);
  return value;
};

// Errors thrown below reach the error handler: Express 5 also catches rejected promises.

export const logout = (req: Request, res: Response): void => {
  endSession(req.headers.authorization!.split(' ')[1]);
  res.status(204).end();
};

export const forgotPassword = (req: Request, res: Response): void => {
  const email = req.body?.email;
  if (!isNonEmptyString(email) || !EMAIL_PATTERN.test(email.trim())) throw new AppError('A valid email is required', 400);
  accountService.requestPasswordReset(email);
  res.status(200).json({ message: 'If that address has an account, a reset link is on its way.' });
};

export const resetPassword = async (req: Request, res: Response): Promise<void> => {
  const token = requireText(req.body?.token, 'token is required');
  const password = req.body?.password;
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new AppError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`, 400);
  }
  await accountService.resetPassword(token, password);
  res.status(200).json({ message: 'Password changed. Log in with your new password.' });
};

export const verifyEmail = (req: Request, res: Response): void => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  if (!/^\d{6}$/.test(code)) throw new AppError('Enter the 6-digit code from your email', 400);
  res.status(200).json(accountService.verifyEmail(req.user!.id, code));
};

export const resendVerification = (req: Request, res: Response): void => {
  accountService.resendVerification(req.user!.id);
  res.status(200).json({ message: 'A new confirmation link is on its way.' });
};
