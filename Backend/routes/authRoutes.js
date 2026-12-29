import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { validateBody } from '../middleware/validationMiddleware.js';
import { authenticate } from '../middleware/authMiddleware.js';
import {
  loginRateLimiter,
  otpRateLimiter,
  approvalCallLimiter,
} from '../middleware/rateLimitMiddleware.js';
import {
  register,
  registerSchema,
  sendEmailOtp,
  sendMobileOtp,
  approveMobileByCall,
  approveMobileSchema,
  verifyEmailOtp,
  verifyMobileOtp,
  otpSendSchema,
  otpVerifySchema,
  completeRegistration,
  login,
  loginSchema,
  refreshSession,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
  listSessions,
  revokeSession,
  revokeOtherSessions,
} from '../controllers/authController.js';

const router = Router();

router.post('/register', validateBody(registerSchema), asyncHandler(register));
router.post(
  '/send-email-otp',
  otpRateLimiter,
  validateBody(otpSendSchema),
  asyncHandler(sendEmailOtp)
);
router.post(
  '/send-mobile-otp',
  otpRateLimiter,
  validateBody(otpSendSchema),
  asyncHandler(sendMobileOtp)
);
router.post(
  '/approve-mobile',
  otpRateLimiter,
  approvalCallLimiter,
  validateBody(approveMobileSchema),
  asyncHandler(approveMobileByCall)
);
router.post('/verify-email-otp', validateBody(otpVerifySchema), asyncHandler(verifyEmailOtp));
router.post('/verify-mobile-otp', validateBody(otpVerifySchema), asyncHandler(verifyMobileOtp));
router.post('/complete-registration', asyncHandler(completeRegistration));
router.post('/login', loginRateLimiter, validateBody(loginSchema), asyncHandler(login));
router.post('/refresh', asyncHandler(refreshSession));
router.post('/logout', authenticate, asyncHandler(logout));
router.post('/forgot-password', otpRateLimiter, asyncHandler(forgotPassword));
router.post('/reset-password', asyncHandler(resetPassword));
router.post('/change-password', authenticate, asyncHandler(changePassword));
router.get('/sessions', authenticate, asyncHandler(listSessions));
router.delete('/sessions/:sessionId', authenticate, asyncHandler(revokeSession));

router.delete('/sessions', authenticate, asyncHandler(revokeOtherSessions));

export default router;
