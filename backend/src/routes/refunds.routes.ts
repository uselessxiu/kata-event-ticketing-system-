import { Router } from 'express';
import * as refundsController from '../controllers/refunds.controller';
import { authenticate, requireRole } from '../middleware';

const refundsRouter = Router();

// Every refund route requires a logged-in user.
refundsRouter.use(authenticate);

// Issuing a refund is an admin action; customers can only read their own refunds.
refundsRouter.post('/', requireRole('admin'), refundsController.createRefund);
refundsRouter.get('/', refundsController.listRefunds);
refundsRouter.get('/:id', refundsController.getRefundById);

export default refundsRouter;
