import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';
import { createUser, findUserByEmail, User, UserRole } from '../models/user.model';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthResult {
  user: PublicUser;
  token: string;
}

const BCRYPT_ROUNDS = 10;

const toPublicUser = ({ id, name, email, role }: User): PublicUser => ({ id, name, email, role });

const signToken = (user: User): string =>
  jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });

export const register = async (input: RegisterInput): Promise<AuthResult> => {
  const email = input.email.trim().toLowerCase();

  if (findUserByEmail(email)) {
    throw new AppError('Email is already registered', 409);
  }

  const user = createUser({
    id: randomUUID(),
    name: input.name.trim(),
    email,
    passwordHash: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
    role: input.role,
    createdAt: new Date(),
  });

  return { user: toPublicUser(user), token: signToken(user) };
};

// Dummy hash so unknown emails cost the same as wrong passwords (avoids user enumeration by timing).
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

export const login = async (emailInput: string, password: string): Promise<AuthResult> => {
  const user = findUserByEmail(emailInput.trim());
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !valid) {
    throw new AppError('Invalid email or password', 401);
  }

  return { user: toPublicUser(user), token: signToken(user) };
};

// TDD scaffold: not implemented yet.
export const seedAdmin = async (_email: string | undefined, _password: string | undefined): Promise<void> => {
  throw new Error('Not implemented: seedAdmin');
};
