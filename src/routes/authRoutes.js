import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { changePasswordSchema, loginSchema } from '../models/authSchemas.js';

const router = Router();

router.post('/login', validate(loginSchema, 'body'), authController.login);
router.post('/logout', authController.logout);
router.get('/me', authenticate, authController.me);
router.patch(
  '/password',
  authenticate,
  validate(changePasswordSchema, 'body'),
  authController.changePassword,
);

export default router;
