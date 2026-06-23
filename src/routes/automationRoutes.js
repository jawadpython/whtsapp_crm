import { Router } from 'express';
import { automationController } from '../controllers/automationController.js';
import { authenticate, requireAdmin } from '../middleware/authMiddleware.js';
import { validate, validateRequest } from '../middleware/validateMiddleware.js';
import { idParamSchema } from '../models/commonSchemas.js';
import { automationRuleSchema, updateAutomationRuleSchema } from '../models/crmSchemas.js';

const router = Router();

router.use(authenticate);

router.get('/', automationController.list);

router.use(requireAdmin);

router.post('/', validate(automationRuleSchema, 'body'), automationController.create);
router.patch(
  '/:id',
  validateRequest({ params: idParamSchema }),
  validate(updateAutomationRuleSchema, 'body'),
  automationController.update,
);
router.delete(
  '/:id',
  validateRequest({ params: idParamSchema }),
  automationController.remove,
);

export default router;
