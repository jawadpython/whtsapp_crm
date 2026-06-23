import { Router } from 'express';
import { leadController } from '../controllers/leadController.js';
import { messageController } from '../controllers/messageController.js';
import { noteController } from '../controllers/noteController.js';
import { labelController } from '../controllers/labelController.js';
import { authenticate, requireAdmin } from '../middleware/authMiddleware.js';
import { validate, validateRequest } from '../middleware/validateMiddleware.js';
import { idParamSchema, paginationSchema } from '../models/commonSchemas.js';
import {
  createLeadSchema,
  listLeadsQuerySchema,
  noteSchema,
  sendMessageSchema,
  updateLeadSchema,
  updateLeadStatusSchema,
  updateNoteSchema,
} from '../models/leadSchemas.js';
import { z } from 'zod';

const router = Router();
const noteIdSchema = z.object({ noteId: z.coerce.number().int().positive() });
const labelIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  labelId: z.coerce.number().int().positive(),
});

router.use(authenticate);

router.get('/', validate(listLeadsQuerySchema, 'query'), leadController.list);
router.post('/repair-names', requireAdmin, leadController.repairNames);
router.post('/', validate(createLeadSchema, 'body'), leadController.create);

router.get(
  '/:id/messages',
  validateRequest({ params: idParamSchema }),
  validate(paginationSchema, 'query'),
  messageController.getByLeadId,
);
router.post(
  '/:id/messages',
  validateRequest({ params: idParamSchema }),
  validate(sendMessageSchema, 'body'),
  messageController.sendToLead,
);
router.post(
  '/:id/read',
  validateRequest({ params: idParamSchema }),
  messageController.markLeadRead,
);

router.get(
  '/:id/notes',
  validateRequest({ params: idParamSchema }),
  noteController.list,
);
router.post(
  '/:id/notes',
  validateRequest({ params: idParamSchema }),
  validate(noteSchema, 'body'),
  noteController.create,
);
router.patch(
  '/:id/notes/:noteId',
  validateRequest({ params: idParamSchema.merge(noteIdSchema) }),
  validate(updateNoteSchema, 'body'),
  noteController.update,
);
router.delete(
  '/:id/notes/:noteId',
  validateRequest({ params: idParamSchema.merge(noteIdSchema) }),
  noteController.remove,
);

router.post(
  '/:id/labels/:labelId',
  validateRequest({ params: labelIdParamSchema }),
  labelController.addToLead,
);
router.delete(
  '/:id/labels/:labelId',
  validateRequest({ params: labelIdParamSchema }),
  labelController.removeFromLead,
);

router.get(
  '/:id',
  validateRequest({ params: idParamSchema }),
  leadController.getById,
);
router.patch(
  '/:id/status',
  validateRequest({ params: idParamSchema }),
  validate(updateLeadStatusSchema, 'body'),
  leadController.updateStatus,
);
router.patch(
  '/:id',
  validateRequest({ params: idParamSchema }),
  validate(updateLeadSchema, 'body'),
  leadController.update,
);
router.delete(
  '/:id',
  validateRequest({ params: idParamSchema }),
  leadController.remove,
);

export default router;
