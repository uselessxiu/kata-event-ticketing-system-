import { Router } from 'express';
import * as paymentsController from '../controllers/payments.controller';
import { authenticate } from '../middleware';

const paymentsRouter = Router();

// Every payment route requires a logged-in user.
paymentsRouter.use(authenticate);

paymentsRouter.post('/', paymentsController.createPayment);
paymentsRouter.get('/', paymentsController.listMyPayments);
paymentsRouter.get('/:id', paymentsController.getPaymentById);

export default paymentsRouter;
