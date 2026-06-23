import { userService } from '../services/userService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const userController = {
  async list(_req, res, next) {
    try {
      const users = await userService.list();
      return sendSuccess(res, users);
    } catch (error) {
      return next(error);
    }
  },

  async getById(req, res, next) {
    try {
      const user = await userService.getById(req.params.id);
      return sendSuccess(res, user);
    } catch (error) {
      return next(error);
    }
  },

  async create(req, res, next) {
    try {
      const user = await userService.create(req.body, req.user.id);
      return sendSuccess(res, user, 201);
    } catch (error) {
      return next(error);
    }
  },

  async update(req, res, next) {
    try {
      const user = await userService.update(req.params.id, req.body);
      return sendSuccess(res, user);
    } catch (error) {
      return next(error);
    }
  },

  async remove(req, res, next) {
    try {
      const result = await userService.remove(req.params.id, req.user.id);
      return sendSuccess(res, result);
    } catch (error) {
      return next(error);
    }
  },
};
