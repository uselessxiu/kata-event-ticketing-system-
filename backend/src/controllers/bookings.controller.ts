import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import * as bookingsService from '../services/bookings.service';
import { listTicketsFor } from '../services/tickets.service';
import { isUuid } from '../utils/validation';

// Routes run behind `authenticate`, so req.user is always set here.

const requireId = (req: Request): string => {
  const id = String(req.params.id);
  if (!isUuid(id)) throw new AppError('Invalid booking id', 400);
  return id;
};

export const createBooking = (req: Request, res: Response, next: NextFunction): void => {
  try {
    const { eventId, quantity = 1 } = req.body ?? {};

    if (!isUuid(eventId)) throw new AppError('eventId must be a valid event id', 400);
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity <= 0) {
      throw new AppError('quantity must be a positive integer', 400);
    }

    const booking = bookingsService.createBooking({ userId: req.user!.id, eventId, quantity });
    res.status(201).json({ ...booking, status: bookingsService.shownStatus(booking) });
  } catch (err) {
    next(err);
  }
};

/** POST /events/:id/book with { tickets }. */
export const bookEvent = (req: Request, res: Response): void => {
  const eventId = String(req.params.id);
  if (!isUuid(eventId)) throw new AppError('Invalid event id', 400);
  const tickets = req.body?.tickets;
  if (!Number.isInteger(tickets) || tickets <= 0) throw new AppError('tickets must be a whole number of at least 1', 400);

  const booking = bookingsService.createBooking({ userId: req.user!.id, eventId, quantity: tickets });
  res.status(201).json({ ...booking, status: bookingsService.shownStatus(booking), tickets });
};

export const listMyBookings = (req: Request, res: Response, next: NextFunction): void => {
  try {
    const bookings = bookingsService.listUserBookings(req.user!.id).map(bookingsService.describeBooking);
    res.status(200).json(bookings.map((booking) => ({ ...booking, tickets: booking.quantity })));
  } catch (err) {
    next(err);
  }
};

export const getBookingById = (req: Request, res: Response, next: NextFunction): void => {
  try {
    res.status(200).json(bookingsService.describeBooking(bookingsService.getUserBooking(requireId(req), req.user!.id)));
  } catch (err) {
    next(err);
  }
};

export const cancelBooking = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    res.status(200).json(bookingsService.describeBooking(await bookingsService.cancelBooking(requireId(req), req.user!.id)));
  } catch (err) {
    next(err);
  }
};

export const listTickets = (req: Request, res: Response): void => {
  res.status(200).json(listTicketsFor(requireId(req), req.user!.id));
};
