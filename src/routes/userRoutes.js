import { Router } from 'express';
import { userController } from '../controllers/userController.js';
import { authenticate, requireAdmin } from '../middleware/authMiddleware.js';
import { validate, validateRequest } from '../middleware/validateMiddleware.js';
import { idParamSchema } from '../models/commonSchemas.js';
import { createUserSchema, updateUserSchema } from '../models/crmSchemas.js';

const router = Router();

router.use(authenticate);

router.get('/', userController.list);
router.get(
  '/:id',
  validateRequest({ params: idParamSchema }),
  userController.getById,
);

router.use(requireAdmin);

router.post('/', validate(createUserSchema, 'body'), userController.create);
router.patch(
  '/:id',
  validateRequest({ params: idParamSchema }),
  validate(updateUserSchema, 'body'),
  userController.update,
);
router.delete(
  '/:id',
  validateRequest({ params: idParamSchema }),
  userController.remove,
);

export default router;
