import { Request, Response } from 'express';
import * as adminService from '../services/admin.service';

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
