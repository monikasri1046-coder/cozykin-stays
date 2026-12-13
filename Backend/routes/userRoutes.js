import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { uploadPublicImage } from '../middleware/uploadMiddleware.js';
import {
  getProfile,
  updateProfile,
  uploadProfilePhoto,
  updateContact,
  getUserHistory,
  getConsents,
  updateConsent,
  submitDataRequest,
  submitAppeal,
} from '../controllers/userController.js';

import { listMeDataRequestsRecords, listMeAppealsRecords } from '../controllers/userController.js';

const router = Router();

router.use(authenticate);
router.get('/me', asyncHandler(getProfile));
router.put('/me', asyncHandler(updateProfile));
router.post('/me/photo', uploadPublicImage.single('photo'), asyncHandler(uploadProfilePhoto));
router.put('/me/contact', asyncHandler(updateContact));
router.get('/me/history', asyncHandler(getUserHistory));
router.get('/me/consents', asyncHandler(getConsents));
router.put('/me/consents', asyncHandler(updateConsent));
router.post('/me/data-requests', asyncHandler(submitDataRequest));
router.post('/me/appeals', asyncHandler(submitAppeal));

router.get('/me/data-requests', asyncHandler(listMeDataRequestsRecords));
router.get('/me/appeals', asyncHandler(listMeAppealsRecords));

export default router;
