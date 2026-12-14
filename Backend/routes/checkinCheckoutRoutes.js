import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import { uploadPublicImage } from '../middleware/uploadMiddleware.js';
import {
  performCheckIn,
  requestCheckOut,
  adminCompleteCheckOut,
  submitEmergencyLeave,
} from '../controllers/checkinCheckoutController.js';

import {
  listCurrentRecords,
  listEmergencyLeaveRecords,
} from '../controllers/checkinCheckoutController.js';

const router = Router();

router.use(authenticate);
router.post(
  '/check-in',
  uploadPublicImage.array('conditionPhotos', 6),
  asyncHandler(performCheckIn)
);
router.post('/check-out', uploadPublicImage.array('finalPhotos', 6), asyncHandler(requestCheckOut));
router.patch(
  '/admin/check-out/:checkOutId/complete',
  requirePermission('checkout'),
  asyncHandler(adminCompleteCheckOut)
);
router.post('/emergency-leave', asyncHandler(submitEmergencyLeave));

router.get('/current', asyncHandler(listCurrentRecords));
router.get('/emergency-leave', asyncHandler(listEmergencyLeaveRecords));

export default router;
