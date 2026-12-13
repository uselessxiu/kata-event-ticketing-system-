import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import { countBookedTickets } from '../models/booking.model';
import * as eventModel from '../models/event.model';
import * as eventsService from '../services/events.service';
import { isUuid } from '../utils/validation';

// Requires a calendar date up front so Date.parse can't accept loose strings like "1".
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}/;
const EVENT_CODE_PATTERN = /^[A-Z0-9_-]{1,30}$/;

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

/** Parses an ISO date string to epoch ms, or throws a 400 naming the field. */
const parseDate = (value: unknown, field: string): number => {
  const time = typeof value === 'string' && ISO_DATE_PATTERN.test(value) ? Date.parse(value) : NaN;
  if (Number.isNaN(time)) throw new AppError(`${field} must be a valid ISO 8601 date`, 400);
  return time;
};

/** Parses a non-negative number from a query string value, or throws a 400. */
const parsePrice = (value: unknown, field: string): number => {
  const num = typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(num) || num < 0) throw new AppError(`${field} must be a non-negative number`, 400);
  return num;
};

const optionalString = (value: unknown, field: string): string | undefined => {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new AppError(`${field} must be a string`, 400);
  return value.trim() || undefined;
};

/** Validates the event fields present in `body`. With `partial` false, the required ones must all be there. */
const parseEventFields = (body: Record<string, unknown>, partial: boolean): Partial<eventModel.NewEvent> => {
  const { description, category, date, price, capacity } = body;
  // "name" and "venue" are also accepted as "title" and "location".
  const title = body.name ?? body.title;
  const location = body.venue ?? body.location;
  const fields: Partial<eventModel.NewEvent> = {};
  const present = (value: unknown) => !partial || value !== undefined;

  if (present(title)) {
    if (!isNonEmptyString(title)) throw new AppError('name is required', 400);
    fields.title = title.trim();
  }
  if (present(location)) {
    if (!isNonEmptyString(location)) throw new AppError('venue is required', 400);
    fields.location = location.trim();
  }
  if (present(category)) {
    if (!isNonEmptyString(category)) throw new AppError('category is required', 400);
    fields.category = category.trim();
  }
  if (present(date)) {
    if (date === undefined) throw new AppError('date is required', 400);
    const time = parseDate(date, 'date');
    if (time <= Date.now()) throw new AppError('date must be in the future', 400);
    fields.date = new Date(time).toISOString();
  }
  if (present(price)) {
    // Payment providers cannot charge less than 1 rupee.
    if (typeof price !== 'number' || !Number.isFinite(price) || (price !== 0 && !(price >= 1))) {
      throw new AppError('price must be 0 (free) or at least 1', 400);
    }
    fields.price = price;
  }
  if (present(capacity)) {
    if (typeof capacity !== 'number' || !Number.isInteger(capacity) || capacity <= 0) {
      throw new AppError('capacity must be a positive integer', 400);
    }
    fields.capacity = capacity;
  }
  // Optional when creating. Compared in capitals, so "rock-1" and "ROCK-1" are the same code.
  if (body.code !== undefined) {
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    if (!EVENT_CODE_PATTERN.test(code)) {
      throw new AppError('code must be 1 to 30 letters, numbers, hyphens or underscores', 400);
    }
    fields.code = code;
  }
  // Optional text: sending "" clears it.
  if (description !== undefined) fields.description = optionalString(description, 'description');
  return fields;
};

const parseStatus = <T extends eventModel.EventStatus>(value: unknown, allowed: readonly T[]): T => {
  if (!allowed.includes(value as T)) throw new AppError(`status must be one of: ${allowed.join(', ')}`, 400);
  return value as T;
};

/** An event as the API shows it, under both sets of field names. */
const present = (event: eventModel.Event) => ({ ...event, name: event.title, venue: event.location });

const withAvailability = (event: eventModel.Event) => ({
  ...present(event),
  ticketsRemaining: Math.max(0, event.capacity - countBookedTickets(event.id)),
});

export const createEvent = (req: Request, res: Response, next: NextFunction): void => {
  try {
    const body = req.body ?? {};
    const fields = parseEventFields(body, false) as Omit<eventModel.NewEvent, 'status' | 'createdBy'>;
    const status = body.status === undefined ? 'published' : parseStatus(body.status, ['draft', 'published'] as const);

    res.status(201).json(present(eventsService.createEvent({ ...fields, status, createdBy: req.user!.id })));
  } catch (err) {
    next(err);
  }
};

export const updateEvent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const id = String(req.params.id);
    if (!isUuid(id)) throw new AppError('Invalid event id', 400);

    const body = req.body ?? {};
    const changes = parseEventFields(body, true);
    if (body.status !== undefined) {
      changes.status = parseStatus(body.status, ['draft', 'published', 'cancelled'] as const);
    }
    if (Object.keys(changes).length === 0) throw new AppError('No changes were provided', 400);

    res.status(200).json(present(await eventsService.updateEvent(id, changes, req.user!)));
  } catch (err) {
    next(err);
  }
};

export const deleteEvent = (req: Request, res: Response): void => {
  const id = String(req.params.id);
  if (!isUuid(id)) throw new AppError('Invalid event id', 400);
  eventsService.deleteEvent(id, req.user!);
  res.status(204).end();
};

/** The filters in a query string, checked. */
const parseFilters = (query: Request['query']): eventModel.EventFilters => {
  const { category, location, q, from, to, minPrice, maxPrice } = query;
  const filters: eventModel.EventFilters = {
    category: optionalString(category, 'category'),
    location: optionalString(location, 'location'),
    q: optionalString(q, 'q'),
    from: from === undefined ? undefined : parseDate(from, 'from'),
    to: to === undefined ? undefined : parseDate(to, 'to'),
    minPrice: minPrice === undefined ? undefined : parsePrice(minPrice, 'minPrice'),
    maxPrice: maxPrice === undefined ? undefined : parsePrice(maxPrice, 'maxPrice'),
  };

  if (filters.from !== undefined && filters.to !== undefined && filters.from > filters.to) {
    throw new AppError('from must not be after to', 400);
  }
  if (filters.minPrice !== undefined && filters.maxPrice !== undefined && filters.minPrice > filters.maxPrice) {
    throw new AppError('minPrice must not be greater than maxPrice', 400);
  }
  return filters;
};

/** The public sees events still to come, whatever date the filters ask for. */
const upcoming = (filters: eventModel.EventFilters) =>
  eventModel.listEvents({ ...filters, from: Math.max(filters.from ?? 0, Date.now()) }).map(withAvailability);

export const listEvents = (req: Request, res: Response, next: NextFunction): void => {
  try {
    res.status(200).json(upcoming(parseFilters(req.query)));
  } catch (err) {
    next(err);
  }
};

/** Upcoming events by name, venue, category, date range or price range. */
export const searchEvents = (req: Request, res: Response): void => {
  const filters = parseFilters(req.query);
  res.status(200).json(
    upcoming({
      ...filters,
      q: optionalString(req.query.name, 'name') ?? filters.q,
      venue: optionalString(req.query.venue, 'venue'),
    }),
  );
};

export const addSeats = (req: Request, res: Response): void => {
  const id = String(req.params.id);
  if (!isUuid(id)) throw new AppError('Invalid event id', 400);
  const seats = req.body?.seats;
  if (!Number.isSafeInteger(seats) || seats <= 0) throw new AppError('seats must be a whole number of at least 1', 400);

  res.status(200).json(withAvailability(eventsService.addSeats(id, seats, req.user!)));
};

export const getEventById = (req: Request, res: Response, next: NextFunction): void => {
  try {
    const id = String(req.params.id);
    if (!isUuid(id)) throw new AppError('Invalid event id', 400);

    const event = eventModel.findEventById(id);
    if (!event || event.status === 'draft') throw new AppError('Event not found', 404);

    res.status(200).json(withAvailability(event));
  } catch (err) {
    next(err);
  }
};
