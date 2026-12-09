import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireVerifiedUser } from '../middleware/roleMiddleware.js';
import {
  findRoommates,
  sendMatchRequest,
  listMyMatchRequests,
  respondToMatchRequest,
  blockUser,
} from '../controllers/roommateController.js';

const router = Router();

router.use(authenticate, requireVerifiedUser);
router.get('/find', asyncHandler(findRoommates));
router.get('/requests', asyncHandler(listMyMatchRequests));
router.post('/requests', asyncHandler(sendMatchRequest));
router.patch('/requests/:requestId/respond', asyncHandler(respondToMatchRequest));
router.post('/block', asyncHandler(blockUser));

export default router;
