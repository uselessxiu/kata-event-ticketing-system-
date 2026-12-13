import { Router } from 'express';
import * as authController from '../controllers/auth.controller';
import { authenticate, limitLogins } from '../middleware';

const authRouter = Router();

authRouter.post('/register', authController.register);
authRouter.post('/logout', authenticate, authController.logout);
authRouter.post('/login', limitLogins, authController.login);
authRouter.get('/me', authenticate, authController.getProfile);
authRouter.patch('/me', authenticate, authController.updateProfile);

export default authRouter;
