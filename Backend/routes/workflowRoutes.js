import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validationMiddleware.js';
import {
  contact,
  contactSchema,
  inbox,
  resolveContact,
  listLeave,
  requestLeave,
  leaveSchema,
  changeLeave,
  reviewLeave,
} from '../controllers/workflowController.js';

const router = Router();
router.post('/contact', validateBody(contactSchema), asyncHandler(contact));
router.get('/admin/contact', authenticate, requirePermission('complaints'), asyncHandler(inbox));
router.patch(
  '/admin/contact/:id',
  authenticate,
  requirePermission('complaints'),
  asyncHandler(resolveContact)
);
router.get('/leave-requests', authenticate, asyncHandler(listLeave));
router.post('/leave-requests', authenticate, validateBody(leaveSchema), asyncHandler(requestLeave));
router.patch('/leave-requests/:id', authenticate, asyncHandler(changeLeave));
router.get(
  '/admin/leave-requests',
  authenticate,
  requirePermission('checkout'),
  asyncHandler(listLeave)
);
router.patch(
  '/admin/leave-requests/:id',
  authenticate,
  requirePermission('checkout'),
  asyncHandler(reviewLeave)
);

export default router;
