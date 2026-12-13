import { Router } from 'express';
import adminRouter from './admin.routes';
import authRouter from './auth.routes';
import bookingsRouter from './bookings.routes';
import eventsRouter from './events.routes';
import paymentsRouter from './payments.routes';
import refundsRouter from './refunds.routes';

const router = Router();

router.use('/admin', adminRouter);
router.use('/auth', authRouter);
router.use('/events', eventsRouter);
router.use('/bookings', bookingsRouter);
router.use('/payments', paymentsRouter);
router.use('/refunds', refundsRouter);

export default router;
