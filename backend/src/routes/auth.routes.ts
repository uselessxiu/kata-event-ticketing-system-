import { Router } from 'express';
import * as authController from '../controllers/auth.controller';
import { authenticate } from '../middleware';

const authRouter = Router();

authRouter.post('/register', authController.register);
authRouter.post('/login', authController.login);
authRouter.get('/me', authenticate, authController.getProfile);
authRouter.patch('/me', authenticate, authController.updateProfile);

export default authRouter;
