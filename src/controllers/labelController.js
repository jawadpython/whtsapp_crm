import { labelService } from '../services/labelService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const labelController = {
  async list(_req, res, next) {
    try {
      const labels = await labelService.list();
      return sendSuccess(res, labels);
    } catch (error) {
      return next(error);
    }
  },

  async create(req, res, next) {
    try {
      const label = await labelService.create(req.body);
      return sendSuccess(res, label, 201);
    } catch (error) {
      return next(error);
    }
  },

  async update(req, res, next) {
    try {
      const label = await labelService.update(req.params.id, req.body);
      return sendSuccess(res, label);
    } catch (error) {
      return next(error);
    }
  },

  async remove(req, res, next) {
    try {
      const result = await labelService.remove(req.params.id);
      return sendSuccess(res, result);
    } catch (error) {
      return next(error);
    }
  },

  async addToLead(req, res, next) {
    try {
      const result = await labelService.addToLead(
        Number(req.params.id),
        Number(req.params.labelId),
        req.user.id,
      );
      return sendSuccess(res, result, 201);
    } catch (error) {
      return next(error);
    }
  },

  async removeFromLead(req, res, next) {
    try {
      const result = await labelService.removeFromLead(
        Number(req.params.id),
        Number(req.params.labelId),
        req.user.id,
      );
      return sendSuccess(res, result);
    } catch (error) {
      return next(error);
    }
  },
};
