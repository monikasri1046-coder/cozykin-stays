import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermission, requireVerifiedUser } from '../middleware/roleMiddleware.js';
import {
  createReplacementRequest,
  getMyReplacementWorkflow,
  adminApproveReplacement,
  findReplacementCandidates,
  inviteReplacementCandidate,
  candidateRespondReplacement,
  finalizeReplacement,
} from '../controllers/replacementController.js';

import { listInvitationsRecords } from '../controllers/replacementController.js';

const router = Router();

router.use(authenticate);
router.post('/', requireVerifiedUser, asyncHandler(createReplacementRequest));
router.get('/my-workflow', asyncHandler(getMyReplacementWorkflow));
router.patch(
  '/admin/:replacementId/review',
  requirePermission('replacements'),
  asyncHandler(adminApproveReplacement)
);
router.get('/:replacementId/candidates', asyncHandler(findReplacementCandidates));
router.post('/:replacementId/invite', asyncHandler(inviteReplacementCandidate));
router.patch('/:replacementId/candidate-respond', asyncHandler(candidateRespondReplacement));
router.post(
  '/admin/:replacementId/finalize',
  requirePermission('replacements'),
  asyncHandler(finalizeReplacement)
);

router.get('/invitations', asyncHandler(listInvitationsRecords));

export default router;
