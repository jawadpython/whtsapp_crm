import { leadService } from '../services/leadService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const leadController = {
  async list(req, res, next) {
    try {
      const result = await leadService.list(req.query);
      return sendSuccess(res, result.items, 200, result.meta);
    } catch (error) {
      return next(error);
    }
  },

  async getById(req, res, next) {
    try {
      const lead = await leadService.getById(req.params.id);
      return sendSuccess(res, lead);
    } catch (error) {
      return next(error);
    }
  },

  async create(req, res, next) {
    try {
      const lead = await leadService.create(req.body, req.user.id);
      return sendSuccess(res, lead, 201);
    } catch (error) {
      return next(error);
    }
  },

  async update(req, res, next) {
    try {
      const lead = await leadService.update(req.params.id, req.body, req.user.id);
      return sendSuccess(res, lead);
    } catch (error) {
      return next(error);
    }
  },

  async updateStatus(req, res, next) {
    try {
      const lead = await leadService.updateStatus(req.params.id, req.body.status, req.user.id);
      return sendSuccess(res, lead);
    } catch (error) {
      return next(error);
    }
  },

  async remove(req, res, next) {
    try {
      const result = await leadService.remove(req.params.id, req.user.id);
      return sendSuccess(res, result);
    } catch (error) {
      return next(error);
    }
  },

  async repairNames(_req, res, next) {
    try {
      const result = await leadService.repairContactNames();
      return sendSuccess(res, result);
    } catch (error) {
      return next(error);
    }
  },
};
