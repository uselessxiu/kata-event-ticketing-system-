import { Router } from 'express';
import * as organizerController from '../controllers/organizer.controller';
import { authenticate, requireRole } from '../middleware';

const organizerRouter = Router();

organizerRouter.use(authenticate, requireRole('organizer'));

organizerRouter.get('/events', organizerController.listEvents);
organizerRouter.get('/events/:id', organizerController.getEvent);
organizerRouter.get('/events/:id/bookings', organizerController.listBookings);
organizerRouter.post('/check-in', organizerController.checkIn);

export default organizerRouter;
