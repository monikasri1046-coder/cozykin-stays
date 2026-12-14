import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermission, requireRoles } from '../middleware/roleMiddleware.js';
import { uploadPrivateDocument } from '../middleware/uploadMiddleware.js';
import {
  requestAssistance,
  submitVerification,
  getVerificationStatus,
  listPendingVerifications,
  reviewVerification,
  streamPrivateDocument,
} from '../controllers/verificationController.js';

import { listAdminDocumentsRecords } from '../controllers/verificationController.js';

const router = Router();

router.use(authenticate);
router.post('/assistance', requireRoles('user'), asyncHandler(requestAssistance));
router.post(
  '/submit',
  requireRoles('user'),
  uploadPrivateDocument.fields([
    { name: 'idFront', maxCount: 1 },
    { name: 'idBack', maxCount: 1 },
    { name: 'liveSelfie', maxCount: 1 },
  ]),
  asyncHandler(submitVerification)
);
router.get('/status', asyncHandler(getVerificationStatus));
router.get('/documents/:docId', asyncHandler(streamPrivateDocument));
router.get(
  '/admin/queue',
  requirePermission('verifications'),
  asyncHandler(listPendingVerifications)
);
router.patch(
  '/admin/:userId/review',
  requirePermission('verifications'),
  asyncHandler(reviewVerification)
);

router.get(
  '/admin/:userId/documents',
  requirePermission('verifications'),
  asyncHandler(listAdminDocumentsRecords)
);

export default router;
