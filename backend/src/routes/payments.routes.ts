import { Router } from 'express';
import * as paymentsController from '../controllers/payments.controller';
import * as razorpayController from '../controllers/razorpay.controller';
import { authenticate, limits } from '../middleware';

const paymentsRouter = Router();

// Called by Razorpay itself: proven by its signature header, not by a user token.
paymentsRouter.post('/razorpay/webhook', razorpayController.webhook);

// Every other payment route requires a logged-in user.
paymentsRouter.use(authenticate);

paymentsRouter.post('/', limits.testPayment, paymentsController.createPayment);
paymentsRouter.get('/', paymentsController.listMyPayments);
paymentsRouter.get('/config', razorpayController.getConfig);
paymentsRouter.post('/razorpay/order', limits.razorpayOrder, razorpayController.createOrder);
paymentsRouter.post('/razorpay/verify', limits.razorpayVerify, razorpayController.verifyPayment);
paymentsRouter.get('/:id', paymentsController.getPaymentById);

export default paymentsRouter;
