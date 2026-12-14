import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import {
  submitReview,
  getRoomReviews,
  getMyReviews,
  reportReview,
  adminModerateReview,
  submitComplaint,
  getMyComplaints,
} from '../controllers/reviewController.js';

const router = Router();

router.get('/room/:roomId', asyncHandler(getRoomReviews));

router.use(authenticate);
router.post('/', asyncHandler(submitReview));
router.get('/my', asyncHandler(getMyReviews));
router.post('/:reviewId/report', asyncHandler(reportReview));
router.patch(
  '/admin/:reviewId/moderate',
  requirePermission('reviews'),
  asyncHandler(adminModerateReview)
);

router.post('/complaints', asyncHandler(submitComplaint));
router.get('/complaints/my', asyncHandler(getMyComplaints));

export default router;
