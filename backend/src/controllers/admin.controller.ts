import { Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import * as adminService from '../services/admin.service';
import * as ticketsService from '../services/tickets.service';

// Read-only and synchronous; Express forwards anything thrown here to the error handler.

export const getStats = (_req: Request, res: Response): void => {
  res.status(200).json(adminService.platformStats());
};

export const listEvents = (_req: Request, res: Response): void => {
  res.status(200).json(adminService.eventSummaries());
};

export const listBookings = (req: Request, res: Response): void => {
  const { eventId } = req.query;
  res.status(200).json(adminService.bookingsWithDetails(typeof eventId === 'string' ? eventId : undefined));
};

export const checkIn = (req: Request, res: Response): void => {
  const { code, eventId } = req.body ?? {};
  if (typeof code !== 'string' || code.trim() === '') throw new AppError('A ticket ID is required', 400);
  res.status(200).json(ticketsService.checkIn(code, { eventId: typeof eventId === 'string' && eventId ? eventId : undefined }));
};
