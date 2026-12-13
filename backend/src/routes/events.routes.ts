import { Router } from 'express';
import * as eventsController from '../controllers/events.controller';
import { authenticate, requireRole } from '../middleware';

const eventsRouter = Router();

// Public
eventsRouter.get('/', eventsController.listEvents);
eventsRouter.get('/:id', eventsController.getEventById);

// Admin only
eventsRouter.post('/', authenticate, requireRole('admin'), eventsController.createEvent);
eventsRouter.patch('/:id', authenticate, requireRole('admin'), eventsController.updateEvent);

export default eventsRouter;
