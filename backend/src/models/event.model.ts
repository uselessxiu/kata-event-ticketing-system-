import { randomUUID } from 'node:crypto';

export type EventStatus = 'draft' | 'published' | 'cancelled';

export interface Event {
  id: string;
  title: string;
  description?: string;
  category?: string;
  location: string;
  date: string; // ISO 8601
  price: number; // >= 0 (0 = free)
  capacity: number; // positive integer
  status: EventStatus;
  createdBy: string; // user id of the admin
  createdAt: string;
}

export type NewEvent = Omit<Event, 'id' | 'createdAt'>;

export interface EventFilters {
  category?: string;
  location?: string;
  q?: string;
  from?: number; // epoch ms, inclusive
  to?: number; // epoch ms, inclusive
  minPrice?: number;
  maxPrice?: number;
}

// In-memory store until the PostgreSQL data layer is added; keep access behind these functions
// so a repository can replace this file without touching callers.
const events = new Map<string, Event>();

export const resetEvents = (): void => {
  events.clear();
};

export const createEvent = (input: NewEvent): Event => {
  const event: Event = { ...input, id: randomUUID(), createdAt: new Date().toISOString() };
  events.set(event.id, event);
  return event;
};

export const findEventById = (id: string): Event | undefined => events.get(id);

const sameText = (a: string | undefined, b: string): boolean => a?.toLowerCase() === b.toLowerCase();

/** Every event, whatever its status, soonest first. For admin use. */
export const listAllEvents = (): Event[] => [...events.values()].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

export const updateEvent = (id: string, changes: Partial<NewEvent>): Event | undefined => {
  const event = events.get(id);
  if (!event) return undefined;
  const updated: Event = { ...event, ...changes };
  events.set(id, updated);
  return updated;
};

/** The public listing: published events only. */
export const listEvents = (filters: EventFilters = {}): Event[] =>
  [...events.values()]
    .filter((e) => e.status === 'published')
    .filter((e) => {
      const time = Date.parse(e.date);
      return (
        (filters.category === undefined || sameText(e.category, filters.category)) &&
        (filters.location === undefined || sameText(e.location, filters.location)) &&
        (filters.q === undefined || e.title.toLowerCase().includes(filters.q.toLowerCase())) &&
        (filters.from === undefined || time >= filters.from) &&
        (filters.to === undefined || time <= filters.to) &&
        (filters.minPrice === undefined || e.price >= filters.minPrice) &&
        (filters.maxPrice === undefined || e.price <= filters.maxPrice)
      );
    })
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

export const hasStarted = (event: Event): boolean => Date.parse(event.date) <= Date.now();
