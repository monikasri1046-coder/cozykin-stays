import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermission, requireVerifiedUser } from '../middleware/roleMiddleware.js';
import {
  createBooking,
  getMyBookings,
  adminReviewBooking,
  cancelBooking,
} from '../controllers/bookingController.js';

const router = Router();

router.use(authenticate);
router.get('/my', asyncHandler(getMyBookings));
router.post('/', requireVerifiedUser, asyncHandler(createBooking));
router.post('/:bookingId/cancel', asyncHandler(cancelBooking));
router.patch(
  '/admin/:bookingId/review',
  requirePermission('bookings'),
  asyncHandler(adminReviewBooking)
);

export default router;
