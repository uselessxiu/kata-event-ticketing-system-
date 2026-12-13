import { Router } from 'express';
import * as bookingsController from '../controllers/bookings.controller';
import * as eventsController from '../controllers/events.controller';
import { authenticate, limits, requireRole, requireVerifiedEmail } from '../middleware';

const eventsRouter = Router();

// Public
eventsRouter.get('/', eventsController.listEvents);
eventsRouter.get('/search', eventsController.searchEvents); // before '/:id', which would take it for an id
eventsRouter.get('/:id', eventsController.getEventById);

// Admins manage every event; organizers their own (checked in the service).
const manager = [authenticate, requireRole('admin', 'organizer')];
eventsRouter.post('/', manager, requireVerifiedEmail, eventsController.createEvent);
eventsRouter.patch('/:id', manager, eventsController.updateEvent);
eventsRouter.put('/:id', manager, eventsController.updateEvent);
eventsRouter.delete('/:id', manager, eventsController.deleteEvent);

// Organizers sell tickets; buying them takes a user account.
eventsRouter.post(
  '/:id/book',
  authenticate,
  requireRole('customer', 'admin'),
  limits.booking,
  requireVerifiedEmail,
  bookingsController.bookEvent,
);
eventsRouter.post('/:id/add-seats', authenticate, requireRole('admin'), eventsController.addSeats);

export default eventsRouter;
