import { Router } from 'express';
import * as eventsController from '../controllers/events.controller';
import { authenticate, requireRole, requireVerifiedEmail } from '../middleware';

const eventsRouter = Router();

// Public
eventsRouter.get('/', eventsController.listEvents);
eventsRouter.get('/:id', eventsController.getEventById);

// Admins manage every event; organizers their own (checked in the service).
const manager = [authenticate, requireRole('admin', 'organizer')];
eventsRouter.post('/', manager, requireVerifiedEmail, eventsController.createEvent);
eventsRouter.patch('/:id', manager, eventsController.updateEvent);
eventsRouter.delete('/:id', manager, eventsController.deleteEvent);

export default eventsRouter;
