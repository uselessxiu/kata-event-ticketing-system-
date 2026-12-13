import { Router } from 'express';
import { releaseExpiredHolds } from '../services/holds.service';
import adminRouter from './admin.routes';
import authRouter from './auth.routes';
import bookingsRouter from './bookings.routes';
import organizerRouter from './organizer.routes';
import eventsRouter from './events.routes';
import paymentsRouter from './payments.routes';
import refundsRouter from './refunds.routes';

const router = Router();

// So every seat count and booking below is up to date.
router.use(async (_req, _res, next) => {
  await releaseExpiredHolds();
  next();
});

router.use('/admin', adminRouter);
router.use('/auth', authRouter);
router.use('/events', eventsRouter);
router.use('/organizer', organizerRouter);
router.use('/bookings', bookingsRouter);
router.use('/payments', paymentsRouter);
router.use('/refunds', refundsRouter);

export default router;
