import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { AppError } from '../errors/AppError';
import {
  createUser,
  findUserByEmail,
  findUserById,
  nextAccountId,
  updateUser,
  User,
  UserRole,
} from '../models/user.model';
import { signToken } from '../utils/token';
import { sendVerification } from './account.service';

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
  emailVerified: boolean;
  accountId?: number;
}

export interface AuthResult {
  user: PublicUser;
  token: string;
}

export const BCRYPT_ROUNDS = 10;

export const toPublicUser = ({ id, name, email, role, emailVerified, accountId }: User): PublicUser => ({
  id,
  name,
  email,
  role,
  emailVerified: !!emailVerified,
  ...(accountId !== undefined && { accountId }),
});

export const register = async (input: RegisterInput): Promise<AuthResult> => {
  const email = input.email.trim().toLowerCase();

  // Hashed first: the check and the insert must have no `await` between them.
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  if (findUserByEmail(email)) {
    throw new AppError('Email is already registered', 409);
  }

  const user = createUser({
    id: randomUUID(),
    name: input.name.trim(),
    email,
    passwordHash,
    role: input.role,
    createdAt: new Date(),
    ...(input.role !== 'admin' && { accountId: nextAccountId(input.role) }),
  });
  sendVerification(user);

  return { user: toPublicUser(user), token: signToken(user) };
};

// Dummy hash so unknown emails cost the same as wrong passwords (avoids user enumeration by timing).
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

/** The kinds of account a person can say they are logging in to. Admins fit either. */
export type AccountType = Exclude<UserRole, 'admin'>;

export const login = async (emailInput: string, password: string, accountType?: AccountType): Promise<AuthResult> => {
  const user = findUserByEmail(emailInput.trim());
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !valid) {
    throw new AppError('Invalid email or password', 401);
  }
  // Only said once the password is right, so it reveals nothing to anyone else.
  if (accountType && user.role !== 'admin' && user.role !== accountType) {
    const [kind, choice] = user.role === 'organizer' ? ['an organizer', 'Event organizer'] : ['a user', 'User'];
    throw new AppError(`This is ${kind} account. Choose "${choice}" to log in.`, 403);
  }

  return { user: toPublicUser(user), token: signToken(user) };
};

const MIN_ADMIN_PASSWORD_LENGTH = 8;

/**
 * Creates the administrator account from configuration at startup (admins cannot self-register).
 * Does nothing if unconfigured, and never changes an account that already exists.
 */
export const seedAdmin = async (email: string | undefined, password: string | undefined): Promise<void> => {
  if (!email || !password) return;
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    throw new Error(`ADMIN_PASSWORD must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters`);
  }
  const normalized = email.trim().toLowerCase();
  if (findUserByEmail(normalized)) return;

  createUser({
    id: randomUUID(),
    name: 'Administrator',
    email: normalized,
    passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
    role: 'admin',
    createdAt: new Date(),
    emailVerified: true, // the address comes from our own configuration
  });
};

const requireUser = (id: string): User => {
  const user = findUserById(id);
  if (!user) throw new AppError('Account not found', 404);
  return user;
};

export const getProfile = (id: string): PublicUser => toPublicUser(requireUser(id));

/** Updates the name and/or password. Email and role are deliberately not changeable here. */
export const updateProfile = async (
  id: string,
  changes: { name?: string; currentPassword?: string; newPassword?: string },
): Promise<PublicUser> => {
  const user = requireUser(id);
  let { passwordHash } = user;

  if (changes.newPassword !== undefined) {
    // 400 rather than 401: a typo here must not look like an expired session.
    if (!(await bcrypt.compare(changes.currentPassword ?? '', passwordHash))) {
      throw new AppError('Current password is incorrect', 400);
    }
    passwordHash = await bcrypt.hash(changes.newPassword, BCRYPT_ROUNDS);
  }

  return toPublicUser(updateUser({ ...user, name: changes.name ?? user.name, passwordHash }));
};
