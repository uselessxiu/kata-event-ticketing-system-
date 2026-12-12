export interface Event {
  id: string;
  title: string;
  description?: string;
  category?: string;
  location: string;
  date: string; // ISO 8601
  price: number; // >= 0 (0 = free)
  capacity: number; // positive integer
  createdBy: string; // user id of the admin
  createdAt: string;
}

export type NewEvent = Omit<Event, 'id' | 'createdAt'>;

export interface EventFilters {
  category?: string;
  location?: string;
  q?: string;
  from?: string;
  to?: string;
  minPrice?: number;
  maxPrice?: number;
}

// TDD scaffold: the in-memory store exists, the behaviour does not.
// Keep access behind these functions so a Postgres repository can replace this file later.
const events = new Map<string, Event>();

export const resetEvents = (): void => {
  events.clear();
};

export const createEvent = (_input: NewEvent): Event => {
  throw new Error('Not implemented: createEvent');
};

export const findEventById = (_id: string): Event | undefined => {
  throw new Error('Not implemented: findEventById');
};

export const listEvents = (_filters: EventFilters): Event[] => {
  throw new Error('Not implemented: listEvents');
};
