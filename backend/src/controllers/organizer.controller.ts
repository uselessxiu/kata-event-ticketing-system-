import { Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import { bookingsWithDetails, eventSummaries } from '../services/admin.service';
import { findManagedEvent } from '../services/events.service';
import { isUuid } from '../utils/validation';

// Everything here is limited to events the logged-in organizer created.

const ownEvent = (req: Request) => {
  const id = String(req.params.id);
  if (!isUuid(id)) throw new AppError('Invalid event id', 400);
  return findManagedEvent(id, req.user!);
};

const ownSummaries = (req: Request) => eventSummaries().filter((e) => e.createdBy === req.user!.id);

export const listEvents = (req: Request, res: Response): void => {
  res.status(200).json(ownSummaries(req));
};

export const getEvent = (req: Request, res: Response): void => {
  const { id } = ownEvent(req);
  res.status(200).json(ownSummaries(req).find((e) => e.id === id));
};

export const listBookings = (req: Request, res: Response): void => {
  res.status(200).json(bookingsWithDetails(ownEvent(req).id));
};
