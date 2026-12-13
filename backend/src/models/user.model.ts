export type UserRole = 'customer' | 'organizer' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string; // stored lowercase
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
}

// In-memory store until the PostgreSQL data layer is added; keep access behind these functions
// so swapping in a real repository only touches this file.
const users = new Map<string, User>();

export const findUserByEmail = (email: string): User | undefined => users.get(email.toLowerCase());

export const createUser = (user: User): User => {
  users.set(user.email.toLowerCase(), user);
  return user;
};

export const findUserById = (id: string): User | undefined => [...users.values()].find((u) => u.id === id);

/** Saves changes to an existing user (keyed by email, which does not change). */
export const updateUser = (user: User): User => {
  users.set(user.email.toLowerCase(), user);
  return user;
};
