import { Router } from 'express';
import { settingsController } from '../controllers/settingsController.js';
import { authenticate, requireAdmin } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { automationSettingsSchema, businessSettingsSchema } from '../models/crmSchemas.js';

const router = Router();

router.use(authenticate);

router.get('/', settingsController.getAll);
router.get('/business-names', settingsController.getBusinessNames);
router.patch('/business', requireAdmin, validate(businessSettingsSchema, 'body'), settingsController.updateBusiness);
router.patch(
  '/automation',
  requireAdmin,
  validate(automationSettingsSchema, 'body'),
  settingsController.updateAutomation,
);

export default router;
