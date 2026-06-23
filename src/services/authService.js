import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { userRepository } from '../repositories/userRepository.js';
import { activityService } from './activityService.js';
import { AppError } from '../utils/AppError.js';
import { ACTIVITY_TYPES, ERROR_CODES } from '../utils/constants.js';

const publicUserSelect = (user) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  isActive: user.isActive,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

export const authService = {
  async login(email, password) {
    const user = await userRepository.findByEmail(email);

    if (!user || !user.isActive || user.deletedAt) {
      throw new AppError('Invalid email or password', 401, ERROR_CODES.UNAUTHORIZED);
    }

    const passwordMatch = await bcrypt.compare(password, user.passwordHash);

    if (!passwordMatch) {
      throw new AppError('Invalid email or password', 401, ERROR_CODES.UNAUTHORIZED);
    }

    const token = jwt.sign(
      { sub: String(user.id), role: user.role },
      env.JWT_SECRET,
      { expiresIn: env.JWT_EXPIRES_IN },
    );

    await activityService.log({
      userId: user.id,
      type: ACTIVITY_TYPES.USER_LOGIN,
      description: `User logged in: ${user.email}`,
      metadata: { email: user.email },
    });

    return {
      token,
      user: publicUserSelect(user),
    };
  },

  async changePassword(userId, currentPassword, newPassword) {
    const user = await userRepository.findActiveById(userId);

    if (!user) {
      throw new AppError('User not found', 404, ERROR_CODES.NOT_FOUND);
    }

    const fullUser = await userRepository.findByEmail(user.email);
    const passwordMatch = await bcrypt.compare(currentPassword, fullUser.passwordHash);

    if (!passwordMatch) {
      throw new AppError('Current password is incorrect', 400, ERROR_CODES.VALIDATION_ERROR);
    }

    const passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);
    await userRepository.updatePassword(userId, passwordHash);

    return { updated: true };
  },
};
