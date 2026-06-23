import { Router } from 'express';
import { templateController } from '../controllers/templateController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validate, validateRequest } from '../middleware/validateMiddleware.js';
import { idParamSchema } from '../models/commonSchemas.js';
import { templateSchema, updateTemplateSchema } from '../models/crmSchemas.js';

const router = Router();

router.use(authenticate);

router.get('/', templateController.list);
router.post('/', validate(templateSchema, 'body'), templateController.create);
router.get(
  '/:id',
  validateRequest({ params: idParamSchema }),
  templateController.getById,
);
router.patch(
  '/:id',
  validateRequest({ params: idParamSchema }),
  validate(updateTemplateSchema, 'body'),
  templateController.update,
);
router.delete(
  '/:id',
  validateRequest({ params: idParamSchema }),
  templateController.remove,
);

export default router;
