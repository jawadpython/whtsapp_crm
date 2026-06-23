import { automationService } from '../services/automationService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const automationController = {
  async list(req, res, next) {
    try {
      const activeOnly = req.query.active === 'true';
      const rules = await automationService.list({ activeOnly });
      return sendSuccess(res, rules);
    } catch (error) {
      return next(error);
    }
  },

  async create(req, res, next) {
    try {
      const rule = await automationService.create(req.body);
      return sendSuccess(res, rule, 201);
    } catch (error) {
      return next(error);
    }
  },

  async update(req, res, next) {
    try {
      const rule = await automationService.update(req.params.id, req.body);
      return sendSuccess(res, rule);
    } catch (error) {
      return next(error);
    }
  },

  async remove(req, res, next) {
    try {
      const result = await automationService.remove(req.params.id);
      return sendSuccess(res, result);
    } catch (error) {
      return next(error);
    }
  },
};
