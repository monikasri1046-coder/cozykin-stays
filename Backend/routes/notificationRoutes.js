import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { authenticate } from '../middleware/authMiddleware.js';
import {
  listNotifications,
  markNotificationRead,
  markAllRead,
  deleteNotification,
} from '../controllers/notificationController.js';

const router = Router();

router.use(authenticate);
router.get('/', asyncHandler(listNotifications));
router.patch('/read-all', asyncHandler(markAllRead));
router.patch('/:id/read', asyncHandler(markNotificationRead));
router.delete('/:id', asyncHandler(deleteNotification));

export default router;
