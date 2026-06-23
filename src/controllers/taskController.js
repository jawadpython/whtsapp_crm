import { taskService } from '../services/taskService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const taskController = {
  async list(req, res, next) {
    try {
      const result = await taskService.list(req.query);
      return sendSuccess(res, result.items, 200, result.meta);
    } catch (error) {
      return next(error);
    }
  },

  async getById(req, res, next) {
    try {
      const task = await taskService.getById(req.params.id);
      return sendSuccess(res, task);
    } catch (error) {
      return next(error);
    }
  },

  async create(req, res, next) {
    try {
      const task = await taskService.create(req.body, req.user.id);
      return sendSuccess(res, task, 201);
    } catch (error) {
      return next(error);
    }
  },

  async update(req, res, next) {
    try {
      const task = await taskService.update(req.params.id, req.body, req.user.id);
      return sendSuccess(res, task);
    } catch (error) {
      return next(error);
    }
  },

  async remove(req, res, next) {
    try {
      const result = await taskService.remove(req.params.id);
      return sendSuccess(res, result);
    } catch (error) {
      return next(error);
    }
  },

  async overdueCount(req, res, next) {
    try {
      const assignedToId = req.query.mine === 'true' ? req.user.id : null;
      const count = await taskService.countOverdue(assignedToId);
      return sendSuccess(res, { count });
    } catch (error) {
      return next(error);
    }
  },
};
