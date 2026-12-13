import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import { UserRole } from '../models/user.model';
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
    const { email, password } = req.body ?? {};

    // Malformed credentials are treated the same as wrong ones: 401.
    if (!isNonEmptyString(email) || typeof password !== 'string' || password.length === 0) {
      throw new AppError('Invalid email or password', 401);
    }

    res.status(200).json(await authService.login(email, password));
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

// Errors thrown below reach the error handler: Express 5 also catches rejected promises.

export const logout = (req: Request, res: Response): void => {
  endSession(req.headers.authorization!.split(' ')[1]);
  res.status(204).end();
};
