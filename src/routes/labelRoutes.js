import { Router } from 'express';
import { labelController } from '../controllers/labelController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validate, validateRequest } from '../middleware/validateMiddleware.js';
import { idParamSchema } from '../models/commonSchemas.js';
import { labelSchema, updateLabelSchema } from '../models/crmSchemas.js';

const router = Router();

router.use(authenticate);

router.get('/', labelController.list);
router.post('/', validate(labelSchema, 'body'), labelController.create);
router.patch(
  '/:id',
  validateRequest({ params: idParamSchema }),
  validate(updateLabelSchema, 'body'),
  labelController.update,
);
router.delete(
  '/:id',
  validateRequest({ params: idParamSchema }),
  labelController.remove,
);

export default router;
