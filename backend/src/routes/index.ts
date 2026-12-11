import { Router } from 'express';
import authRouter from './auth.routes';
import bookingsRouter from './bookings.routes';
import eventsRouter from './events.routes';

const router = Router();

router.use('/auth', authRouter);
router.use('/events', eventsRouter);
router.use('/bookings', bookingsRouter);

export default router;
