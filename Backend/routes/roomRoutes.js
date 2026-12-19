import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import { uploadPublicImage } from '../middleware/uploadMiddleware.js';
import {
  listRooms,
  getRoomDetails,
  checkRoomAvailability,
  createRoom,
  updateRoom,
  uploadRoomImages,
  deactivateRoom,
} from '../controllers/roomController.js';

const router = Router();

router.get('/', asyncHandler(listRooms));
router.get('/eligible', authenticate, asyncHandler(listRooms));
router.get('/:roomId', asyncHandler(getRoomDetails));
router.get('/:roomId/availability', asyncHandler(checkRoomAvailability));

router.post('/', authenticate, requirePermission('rooms'), asyncHandler(createRoom));
router.put('/:roomId', authenticate, requirePermission('rooms'), asyncHandler(updateRoom));
router.post(
  '/:roomId/images',
  authenticate,
  requirePermission('rooms'),
  uploadPublicImage.array('images', 8),
  asyncHandler(uploadRoomImages)
);
router.delete('/:roomId', authenticate, requirePermission('rooms'), asyncHandler(deactivateRoom));

export default router;
