import { Router } from 'express';
import { inboxController } from '../controllers/inboxController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { inboxQuerySchema } from '../models/leadSchemas.js';

const router = Router();

router.use(authenticate);

router.get('/conversations', validate(inboxQuerySchema, 'query'), inboxController.list);
router.get('/unread-count', inboxController.unreadCount);
router.get('/unread-by-session', inboxController.unreadBySession);

export default router;
