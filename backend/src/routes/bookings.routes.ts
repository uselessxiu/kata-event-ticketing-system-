import { Router } from 'express';
import * as bookingsController from '../controllers/bookings.controller';
import { authenticate } from '../middleware';

const bookingsRouter = Router();

// Every booking route requires a logged-in user.
bookingsRouter.use(authenticate);

bookingsRouter.post('/', bookingsController.createBooking);
bookingsRouter.get('/', bookingsController.listMyBookings);
bookingsRouter.get('/:id', bookingsController.getBookingById);

export default bookingsRouter;
