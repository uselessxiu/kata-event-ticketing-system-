import { Router } from 'express';
import * as authController from '../controllers/auth.controller';
import { authenticate, limitLogins, limits } from '../middleware';

const authRouter = Router();

authRouter.post('/register', limits.signUp, authController.register);
authRouter.post('/forgot-password', limits.forgotPassword, authController.forgotPassword);
authRouter.post('/reset-password', limits.emailLink, authController.resetPassword);
authRouter.post('/verify-email', authenticate, limits.emailLink, authController.verifyEmail);
authRouter.post('/resend-verification', authenticate, limits.resendVerification, authController.resendVerification);
authRouter.post('/logout', authenticate, authController.logout);
authRouter.post('/login', limitLogins, authController.login);
authRouter.get('/me', authenticate, authController.getProfile);
authRouter.patch('/me', authenticate, limits.passwordChange, authController.updateProfile);

export default authRouter;
