import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import { UserRole } from '../models/user.model';
import * as authService from '../services/auth.service';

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

// TDD scaffold: not implemented yet.
export const getProfile = (_req: Request, _res: Response, next: NextFunction): void => {
  next(new AppError('Not implemented: getProfile', 501));
};

export const updateProfile = (_req: Request, _res: Response, next: NextFunction): void => {
  next(new AppError('Not implemented: updateProfile', 501));
};
