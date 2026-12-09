import { Router } from 'express';
import { asyncHandler } from '../utils/apiResponse.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { getMyPreferences, upsertMyPreferences } from '../controllers/preferencesController.js';

const router = Router();

router.use(authenticate);
router.get('/', asyncHandler(getMyPreferences));
router.put('/', asyncHandler(upsertMyPreferences));

export default router;
