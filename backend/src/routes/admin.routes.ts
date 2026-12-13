import { Router } from 'express';
import * as adminController from '../controllers/admin.controller';
import { authenticate, requireRole } from '../middleware';

const adminRouter = Router();

adminRouter.use(authenticate, requireRole('admin'));

adminRouter.get('/stats', adminController.getStats);
adminRouter.get('/events', adminController.listEvents);
adminRouter.get('/bookings', adminController.listBookings);
adminRouter.post('/check-in', adminController.checkIn);

export default adminRouter;
