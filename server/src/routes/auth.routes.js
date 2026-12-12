import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { authController } from '../controllers/authController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireSameOrigin } from '../middlewares/requireSameOrigin.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/authSchemas.js';

function createAuthLimiter(limit, windowMs) {
  return rateLimit({
    limit,
    windowMs,
    standardHeaders: true,
    legacyHeaders: false,
    handler(_request, response) {
      response.status(429).json({
        success: false,
        message: 'Too many authentication attempts; try again later',
        data: null,
      });
    },
  });
}

export const authRateLimiters = {
  login: createAuthLimiter(10, 15 * 60 * 1000),
  register: createAuthLimiter(5, 60 * 60 * 1000),
  refresh: createAuthLimiter(30, 15 * 60 * 1000),
  passwordReset: createAuthLimiter(5, 15 * 60 * 1000),
};

const router = Router();

router.post(
  '/register',
  requireSameOrigin,
  authRateLimiters.register,
  validateRequest({ body: registerSchema }),
  authController.register,
);
router.post(
  '/login',
  requireSameOrigin,
  authRateLimiters.login,
  validateRequest({ body: loginSchema }),
  authController.login,
);
router.post(
  '/refresh',
  requireSameOrigin,
  authRateLimiters.refresh,
  authController.refresh,
);
router.post('/logout', requireSameOrigin, authController.logout);
router.post('/logout-all', requireSameOrigin, authenticate, authController.logoutAll);
router.get('/me', authenticate, authController.me);
router.post(
  '/change-password',
  requireSameOrigin,
  authenticate,
  validateRequest({ body: changePasswordSchema }),
  authController.changePassword,
);
router.post(
  '/forgot-password',
  requireSameOrigin,
  authRateLimiters.passwordReset,
  validateRequest({ body: forgotPasswordSchema }),
  authController.forgotPassword,
);
router.post(
  '/reset-password',
  requireSameOrigin,
  authRateLimiters.passwordReset,
  validateRequest({ body: resetPasswordSchema }),
  authController.resetPassword,
);

export default router;
