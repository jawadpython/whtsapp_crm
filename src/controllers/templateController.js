import { templateService } from '../services/templateService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const templateController = {
  async list(req, res, next) {
    try {
      const activeOnly = req.query.active === 'true';
      const templates = await templateService.list({ activeOnly });
      return sendSuccess(res, templates);
    } catch (error) {
      return next(error);
    }
  },

  async getById(req, res, next) {
    try {
      const template = await templateService.getById(req.params.id);
      return sendSuccess(res, template);
    } catch (error) {
      return next(error);
    }
  },

  async create(req, res, next) {
    try {
      const template = await templateService.create(req.body, req.user.id);
      return sendSuccess(res, template, 201);
    } catch (error) {
      return next(error);
    }
  },

  async update(req, res, next) {
    try {
      const template = await templateService.update(req.params.id, req.body);
      return sendSuccess(res, template);
    } catch (error) {
      return next(error);
    }
  },

  async remove(req, res, next) {
    try {
      const result = await templateService.remove(req.params.id);
      return sendSuccess(res, result);
    } catch (error) {
      return next(error);
    }
  },
};
