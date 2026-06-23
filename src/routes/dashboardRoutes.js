import { Router } from 'express';
import { dashboardController } from '../controllers/dashboardController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { activityQuerySchema, recentMessagesQuerySchema } from '../models/dashboardSchemas.js';

const router = Router();

router.use(authenticate);

router.get('/stats', dashboardController.getStats);
router.get(
  '/recent-messages',
  validate(recentMessagesQuerySchema, 'query'),
  dashboardController.getRecentMessages,
);
router.get('/activity', validate(activityQuerySchema, 'query'), dashboardController.getActivity);

export default router;
