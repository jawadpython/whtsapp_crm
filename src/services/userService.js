import bcrypt from 'bcrypt';
import { userRepository } from '../repositories/userRepository.js';
import { activityService } from './activityService.js';
import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';
import { ACTIVITY_TYPES, ERROR_CODES, USER_ROLES } from '../utils/constants.js';

export const userService = {
  async list() {
    return userRepository.findAll();
  },

  async getById(id) {
    const user = await userRepository.findById(id);

    if (!user) {
      throw new AppError('User not found', 404, ERROR_CODES.NOT_FOUND);
    }

    return user;
  },

  async create(data, actorId) {
    const existing = await userRepository.findByEmail(data.email.trim().toLowerCase());

    if (existing) {
      throw new AppError('Email already in use', 409, ERROR_CODES.CONFLICT);
    }

    if (!USER_ROLES.includes(data.role)) {
      throw new AppError('Invalid role', 400, ERROR_CODES.VALIDATION_ERROR);
    }

    const passwordHash = await bcrypt.hash(data.password, env.BCRYPT_ROUNDS);

    const user = await userRepository.create({
      email: data.email.trim().toLowerCase(),
      name: data.name.trim(),
      role: data.role,
      passwordHash,
      isActive: true,
    });

    await activityService.log({
      userId: actorId,
      type: ACTIVITY_TYPES.USER_CREATED,
      description: `User created: ${user.email}`,
      metadata: { userId: user.id, role: user.role },
    });

    return user;
  },

  async update(id, data) {
    await this.getById(id);
    const updateData = {};

    if (data.name !== undefined) updateData.name = data.name.trim();
    if (data.role !== undefined) {
      if (!USER_ROLES.includes(data.role)) {
        throw new AppError('Invalid role', 400, ERROR_CODES.VALIDATION_ERROR);
      }
      updateData.role = data.role;
    }
    if (data.isActive !== undefined) updateData.isActive = data.isActive;

    if (data.password) {
      updateData.passwordHash = await bcrypt.hash(data.password, env.BCRYPT_ROUNDS);
    }

    return userRepository.update(id, updateData);
  },

  async remove(id, actorId) {
    if (id === actorId) {
      throw new AppError('Cannot delete your own account', 400, ERROR_CODES.VALIDATION_ERROR);
    }

    await this.getById(id);
    await userRepository.softDelete(id);
    return { id, deleted: true };
  },
};
