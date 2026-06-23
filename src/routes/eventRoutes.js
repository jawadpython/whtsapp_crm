import { Router } from 'express';
import { eventController } from '../controllers/eventController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/stream', authenticate, eventController.stream);

export default router;
