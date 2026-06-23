import { Router } from 'express';
import { taskController } from '../controllers/taskController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validate, validateRequest } from '../middleware/validateMiddleware.js';
import { idParamSchema } from '../models/commonSchemas.js';
import { createTaskSchema, taskListQuerySchema, updateTaskSchema } from '../models/crmSchemas.js';

const router = Router();

router.use(authenticate);

router.get('/overdue-count', taskController.overdueCount);
router.get('/', validate(taskListQuerySchema, 'query'), taskController.list);
router.post('/', validate(createTaskSchema, 'body'), taskController.create);
router.get(
  '/:id',
  validateRequest({ params: idParamSchema }),
  taskController.getById,
);
router.patch(
  '/:id',
  validateRequest({ params: idParamSchema }),
  validate(updateTaskSchema, 'body'),
  taskController.update,
);
router.delete(
  '/:id',
  validateRequest({ params: idParamSchema }),
  taskController.remove,
);

export default router;
