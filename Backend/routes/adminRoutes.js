import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireRoles, requirePermission } from '../middleware/roleMiddleware.js';
import {
  getOverviewStats,
  listUsers,
  updateUserAccountStatus,
  listAppeals,
  reviewAppeal,
  listAllBookings,
  listAllReplacements,
  listEmergencyRequests,
  listAllComplaints,
} from '../controllers/adminController.js';

const router = Router();

router.use(authenticate, requireRoles('admin', 'superadmin'));
router.get('/overview', asyncHandler(getOverviewStats));
router.get('/users', requirePermission('users'), asyncHandler(listUsers));
router.patch('/users/:userId/status', requirePermission('security'), asyncHandler(updateUserAccountStatus));
router.get('/appeals', requirePermission('security'), asyncHandler(listAppeals));
router.patch('/appeals/:appealId/review', requirePermission('security'), asyncHandler(reviewAppeal));
router.get('/bookings', requirePermission('bookings'), asyncHandler(listAllBookings));
router.get('/replacements', requirePermission('replacements'), asyncHandler(listAllReplacements));
router.get('/emergency-requests', requirePermission('checkout'), asyncHandler(listEmergencyRequests));
router.get('/complaints', requirePermission('complaints'), asyncHandler(listAllComplaints));

export default router;
