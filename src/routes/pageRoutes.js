import { Router } from 'express';
import { pageController } from '../controllers/pageController.js';
import {
  redirectIfAuthenticated,
  requirePageAdmin,
  requirePageAuth,
  validatePageLeadId,
} from '../middleware/pageAuthMiddleware.js';

const router = Router();

router.get('/login', redirectIfAuthenticated, pageController.login);
router.get('/', requirePageAuth, pageController.dashboard);
router.get('/inbox', requirePageAuth, pageController.inbox);
router.get('/pipeline', requirePageAuth, pageController.pipeline);
router.get('/leads', requirePageAuth, pageController.leads);
router.get('/leads/:id', requirePageAuth, validatePageLeadId, pageController.leadDetail);
router.get('/tasks', requirePageAuth, pageController.tasks);
router.get('/templates', requirePageAuth, pageController.templates);
router.get('/reports', requirePageAuth, pageController.reports);
router.get('/activities', requirePageAuth, pageController.activities);
router.get('/users', requirePageAuth, requirePageAdmin, pageController.users);
router.get('/settings', requirePageAuth, pageController.settings);

export default router;
