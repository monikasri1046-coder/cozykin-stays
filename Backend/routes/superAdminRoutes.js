import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireRoles } from '../middleware/roleMiddleware.js';
import {
  listAdmins,
  createAdminAccount,
  updateAdminAccount,
  getAuditLogs,
} from '../controllers/superAdminController.js';

const router = Router();

router.use(authenticate, requireRoles('superadmin'));
router.get('/admins', asyncHandler(listAdmins));
router.post('/admins', asyncHandler(createAdminAccount));
router.patch('/admins/:adminId', asyncHandler(updateAdminAccount));
router.get('/audit-logs', asyncHandler(getAuditLogs));

export default router;
