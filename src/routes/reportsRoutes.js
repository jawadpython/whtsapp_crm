import { Router } from 'express';
import { reportsController } from '../controllers/reportsController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticate);
router.get('/summary', reportsController.getSummary);

export default router;
