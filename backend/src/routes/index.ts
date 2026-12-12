import { Router } from 'express';
import authRouter from './auth.routes';
import bookingsRouter from './bookings.routes';
import eventsRouter from './events.routes';
import paymentsRouter from './payments.routes';

const router = Router();

router.use('/auth', authRouter);
router.use('/events', eventsRouter);
router.use('/bookings', bookingsRouter);
router.use('/payments', paymentsRouter);

export default router;
