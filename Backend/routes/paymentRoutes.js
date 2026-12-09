import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { authenticate } from '../middleware/authMiddleware.js';
import {
  createPaymentOrder,
  verifyPayment,
  handlePaymentWebhook,
  getMyPayments,
  requestRefund,
} from '../controllers/paymentController.js';

const router = Router();

router.post('/webhook', asyncHandler(handlePaymentWebhook));

router.use(authenticate);
router.post('/orders', asyncHandler(createPaymentOrder));
router.post('/verify', asyncHandler(verifyPayment));
router.get('/my', asyncHandler(getMyPayments));
router.post('/refunds', asyncHandler(requestRefund));

export default router;
