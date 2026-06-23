import { Router } from 'express';
import { whatsappController } from '../controllers/whatsappController.js';
import { authenticate, requireAdmin } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { z } from 'zod';

const router = Router();

const createSessionSchema = z.object({
  displayName: z.string().trim().min(1).max(80),
});

router.use(authenticate);

router.get('/sessions', whatsappController.listSessions);
router.post('/sessions', validate(createSessionSchema, 'body'), whatsappController.createSession);

router.get('/sessions/:sessionKey/status', whatsappController.getStatus);
router.get('/sessions/:sessionKey/qr', whatsappController.getQrCode);
router.post('/sessions/:sessionKey/reconnect', whatsappController.reconnect);
router.post('/sessions/:sessionKey/sync-history', whatsappController.syncHistory);
router.post('/sessions/:sessionKey/sync-media', whatsappController.syncMedia);
router.post('/sync-all-media', whatsappController.syncAllMedia);
router.post('/clear-and-reimport', requireAdmin, whatsappController.clearAndReimport);

router.get('/status', whatsappController.getStatus);
router.get('/qr', (_req, res) =>
  res.status(410).json({
    success: false,
    message: 'Use GET /api/whatsapp/sessions/:sessionKey/qr',
  }),
);
router.post('/reconnect', (_req, res) =>
  res.status(410).json({
    success: false,
    message: 'Use POST /api/whatsapp/sessions/:sessionKey/reconnect',
  }),
);
router.post('/sync-history', (_req, res) =>
  res.status(410).json({
    success: false,
    message: 'Use POST /api/whatsapp/sessions/:sessionKey/sync-history',
  }),
);

export default router;
