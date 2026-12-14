import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { uploadPublicImage } from '../middleware/uploadMiddleware.js';
import {
  getIceServers,
  listConversations,
  getMessages,
  sendMessage,
} from '../controllers/chatController.js';

const router = Router();

router.use(authenticate);
router.get('/:matchId/ice-servers', asyncHandler(getIceServers));
router.get('/conversations', asyncHandler(listConversations));
router.get('/:matchId/messages', asyncHandler(getMessages));
router.post(
  '/:matchId/messages',
  uploadPublicImage.single('attachment'),
  asyncHandler(sendMessage)
);

export default router;
