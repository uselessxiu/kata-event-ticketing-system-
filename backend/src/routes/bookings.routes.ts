import { Router } from 'express';
import * as bookingsController from '../controllers/bookings.controller';
import { authenticate, limits, requireRole, requireVerifiedEmail } from '../middleware';

const bookingsRouter = Router();

// Every booking route requires a logged-in user.
bookingsRouter.use(authenticate);

// Organizers sell tickets; buying them takes a user account.
bookingsRouter.post('/', requireRole('customer', 'admin'), limits.booking, requireVerifiedEmail, bookingsController.createBooking);
bookingsRouter.get('/', bookingsController.listMyBookings);
bookingsRouter.get('/me', bookingsController.listMyBookings); // before '/:id'
bookingsRouter.get('/:id', bookingsController.getBookingById);
bookingsRouter.get('/:id/tickets', bookingsController.listTickets);
bookingsRouter.post('/:id/cancel', bookingsController.cancelBooking);

export default bookingsRouter;
