import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { db, transaction } from '../db';
import { withoutNulls } from '../db/rows';
import { counters, events } from '../db/schema';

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
  eventNumber: number; // unique, and never reused
  code: string; // unique among events, in capitals
}

/** Without a code, one is made up from the event number. */
export type NewEvent = Omit<Event, 'id' | 'createdAt' | 'eventNumber' | 'code'> & { code?: string };

export interface EventFilters {
  category?: string;
  location?: string;
  venue?: string; // any part of the location
  q?: string;
  from?: number; // epoch ms, inclusive
  to?: number; // epoch ms, inclusive
  minPrice?: number;
  maxPrice?: number;
}

const toEvent = (row: typeof events.$inferSelect) => withoutNulls<Event>(row);

export const resetEvents = (): void => {
  db.delete(events).run();
};

export const findEventById = (id: string): Event | undefined => {
  const row = db.select().from(events).where(eq(events.id, id)).get();
  return row && toEvent(row);
};

const FIRST_EVENT_NUMBER = 1001;

const takeEventNumber = (): number =>
  db
    .insert(counters)
    .values({ name: 'event', value: FIRST_EVENT_NUMBER })
    .onConflictDoUpdate({ target: counters.name, set: { value: sql`${counters.value} + 1` } })
    .returning()
    .get().value;

export const findEventByCode = (code: string): Event | undefined => {
  const row = db.select().from(events).where(eq(events.code, code)).get();
  return row && toEvent(row);
};

/** "EVT-1005", or "EVT-1005-2" and so on if someone has already chosen that for their own event. */
const unusedCode = (eventNumber: number): string => {
  let code = `EVT-${eventNumber}`;
  for (let n = 2; findEventByCode(code); n += 1) code = `EVT-${eventNumber}-${n}`;
  return code;
};

export const createEvent = (input: NewEvent): Event => {
  const id = randomUUID();
  transaction(() => {
    const eventNumber = takeEventNumber();
    const code = input.code ?? unusedCode(eventNumber);
    db.insert(events)
      .values({ ...input, id, createdAt: new Date().toISOString(), eventNumber, code })
      .run();
  });
  return findEventById(id)!;
};

const sameText = (a: string | undefined, b: string): boolean => a?.toLowerCase() === b.toLowerCase();

/** Every event, whatever its status, soonest first. For admin use. */
export const listAllEvents = (): Event[] =>
  db
    .select()
    .from(events)
    .all()
    .map(toEvent)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

export const updateEvent = (id: string, changes: Partial<NewEvent>): Event | undefined => {
  // A key that is present but undefined clears the field; Drizzle would otherwise skip it.
  const values = Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, value ?? null]));
  if (Object.keys(values).length > 0) db.update(events).set(values).where(eq(events.id, id)).run();
  return findEventById(id);
};

export const deleteEvent = (id: string): void => {
  db.delete(events).where(eq(events.id, id)).run();
};

/** The public listing: published events only. */
export const listEvents = (filters: EventFilters = {}): Event[] =>
  db
    .select()
    .from(events)
    .where(eq(events.status, 'published'))
    .all()
    .map(toEvent)
    .filter((e) => {
      const time = Date.parse(e.date);
      return (
        (filters.category === undefined || sameText(e.category, filters.category)) &&
        (filters.location === undefined || sameText(e.location, filters.location)) &&
        (filters.q === undefined || e.title.toLowerCase().includes(filters.q.toLowerCase())) &&
        (filters.venue === undefined || e.location.toLowerCase().includes(filters.venue.toLowerCase())) &&
        (filters.from === undefined || time >= filters.from) &&
        (filters.to === undefined || time <= filters.to) &&
        (filters.minPrice === undefined || e.price >= filters.minPrice) &&
        (filters.maxPrice === undefined || e.price <= filters.maxPrice)
      );
    })
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

export const hasStarted = (event: Event): boolean => Date.parse(event.date) <= Date.now();
