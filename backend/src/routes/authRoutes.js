import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authController } from '../controllers/authController.js';
import { env } from '../config/env.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { adminLoginSchema, googleLoginSchema } from '../validators/authValidator.js';

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again later.',
  },
});

export function createAuthRouter({
  controller = authController,
  authMiddleware = authenticate,
} = {}) {
  const router = Router();

  router.post('/google', authLimiter, validateRequest(googleLoginSchema), controller.googleLogin);
  router.post(
    '/admin/login',
    authLimiter,
    validateRequest(adminLoginSchema),
    controller.adminLogin
  );
  router.get('/me', authMiddleware, controller.getCurrentUser);
  router.post('/logout', authMiddleware, controller.logout);

  return router;
}

export default createAuthRouter();
