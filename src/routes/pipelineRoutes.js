import { Router } from 'express';
import { pipelineController } from '../controllers/pipelineController.js';
import { authenticate, requireAdmin } from '../middleware/authMiddleware.js';
import { validate, validateRequest } from '../middleware/validateMiddleware.js';
import { idParamSchema } from '../models/commonSchemas.js';
import {
  pipelineStageSchema,
  pipelineStageReorderSchema,
  updatePipelineStageSchema,
} from '../models/crmSchemas.js';

const router = Router();

router.use(authenticate);

router.get('/', pipelineController.getBoard);
router.get('/stages', pipelineController.listStages);
router.post('/stages', requireAdmin, validate(pipelineStageSchema, 'body'), pipelineController.createStage);
router.patch(
  '/stages/reorder',
  requireAdmin,
  validate(pipelineStageReorderSchema, 'body'),
  pipelineController.reorderStages,
);
router.patch(
  '/stages/:id',
  requireAdmin,
  validateRequest({ params: idParamSchema }),
  validate(updatePipelineStageSchema, 'body'),
  pipelineController.updateStage,
);
router.delete(
  '/stages/:id',
  requireAdmin,
  validateRequest({ params: idParamSchema }),
  pipelineController.removeStage,
);

export default router;
