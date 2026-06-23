import { Router } from 'express';
import { sendSuccess } from '../utils/apiResponse.js';
import { prisma } from '../utils/prisma.js';
import authRoutes from './authRoutes.js';
import automationRoutes from './automationRoutes.js';
import crmSettingsRoutes from './crmSettingsRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import eventRoutes from './eventRoutes.js';
import inboxRoutes from './inboxRoutes.js';
import labelRoutes from './labelRoutes.js';
import leadRoutes from './leadRoutes.js';
import pageRoutes from './pageRoutes.js';
import pipelineRoutes from './pipelineRoutes.js';
import reportsRoutes from './reportsRoutes.js';
import taskRoutes from './taskRoutes.js';
import templateRoutes from './templateRoutes.js';
import userRoutes from './userRoutes.js';
import whatsappRoutes from './whatsappRoutes.js';

const router = Router();

router.use('/api/auth', authRoutes);
router.use('/api/dashboard', dashboardRoutes);
router.use('/api/inbox', inboxRoutes);
router.use('/api/leads', leadRoutes);
router.use('/api/labels', labelRoutes);
router.use('/api/templates', templateRoutes);
router.use('/api/tasks', taskRoutes);
router.use('/api/users', userRoutes);
router.use('/api/pipeline', pipelineRoutes);
router.use('/api/reports', reportsRoutes);
router.use('/api/settings', crmSettingsRoutes);
router.use('/api/automations', automationRoutes);
router.use('/api/events', eventRoutes);
router.use('/api/whatsapp', whatsappRoutes);
router.use(pageRoutes);

router.get('/health', async (_req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    return sendSuccess(res, {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
