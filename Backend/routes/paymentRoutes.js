import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { requireRoles } from '../middleware/roleMiddleware.js';
import { authenticate } from '../middleware/authMiddleware.js';
import {
  createPaymentOrder,
  verifyPayment,
  handlePaymentWebhook,
  getMyPayments,
  requestRefund,
  listRefunds,
  reviewRefund,
  dispatchRefund,
  listPaymentEvents,
} from '../controllers/paymentController.js';

const router = Router();

router.post('/webhook', asyncHandler(handlePaymentWebhook));

router.use(authenticate);
router.post('/orders', asyncHandler(createPaymentOrder));
router.post('/verify', asyncHandler(verifyPayment));
router.get('/my', asyncHandler(getMyPayments));
router.post('/refunds', asyncHandler(requestRefund));

router.get('/refunds', asyncHandler(listRefunds));
router.get('/admin/refunds', requireRoles('superadmin'), asyncHandler(listRefunds));
router.patch(
  '/admin/refunds/:refundId/review',
  requireRoles('superadmin'),
  asyncHandler(reviewRefund)
);

router.post(
  '/admin/refunds/:refundId/dispatch',
  requireRoles('superadmin'),
  asyncHandler(dispatchRefund)
);
router.get('/admin/events', requireRoles('superadmin'), asyncHandler(listPaymentEvents));

export default router;
