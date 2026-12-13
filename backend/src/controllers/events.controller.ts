import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import * as eventModel from '../models/event.model';
import { isUuid } from '../utils/validation';

// Requires a calendar date up front so Date.parse can't accept loose strings like "1".
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}/;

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

export const createEvent = (req: Request, res: Response, next: NextFunction): void => {
  try {
    const { title, description, category, location, date, price, capacity } = req.body ?? {};

    if (!isNonEmptyString(title)) throw new AppError('title is required', 400);
    if (!isNonEmptyString(location)) throw new AppError('location is required', 400);

    if (date === undefined) throw new AppError('date is required', 400);
    const time = parseDate(date, 'date');
    if (time <= Date.now()) throw new AppError('date must be in the future', 400);

    if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
      throw new AppError('price must be a non-negative number', 400);
    }
    if (typeof capacity !== 'number' || !Number.isInteger(capacity) || capacity <= 0) {
      throw new AppError('capacity must be a positive integer', 400);
    }

    const event = eventModel.createEvent({
      title: title.trim(),
      description: optionalString(description, 'description'),
      category: optionalString(category, 'category'),
      location: location.trim(),
      date: new Date(time).toISOString(),
      price,
      capacity,
      createdBy: req.user!.id,
    });

    res.status(201).json(event);
  } catch (err) {
    next(err);
  }
};

export const listEvents = (req: Request, res: Response, next: NextFunction): void => {
  try {
    const { category, location, q, from, to, minPrice, maxPrice } = req.query;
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

    res.status(200).json(eventModel.listEvents(filters));
  } catch (err) {
    next(err);
  }
};

export const getEventById = (req: Request, res: Response, next: NextFunction): void => {
  try {
    const id = String(req.params.id);
    if (!isUuid(id)) throw new AppError('Invalid event id', 400);

    const event = eventModel.findEventById(id);
    if (!event) throw new AppError('Event not found', 404);

    res.status(200).json(event);
  } catch (err) {
    next(err);
  }
};

// TDD scaffold: not implemented yet.
export const updateEvent = (_req: Request, _res: Response, next: NextFunction): void => {
  next(new AppError('Not implemented: updateEvent', 501));
};
