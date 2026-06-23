import { settingsService } from '../services/settingsService.js';
import { businessNameBlocklistService } from '../services/businessNameBlocklistService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const settingsController = {
  async getAll(_req, res, next) {
    try {
      const settings = await settingsService.getAll();
      return sendSuccess(res, settings);
    } catch (error) {
      return next(error);
    }
  },

  async getBusinessNames(_req, res, next) {
    try {
      await businessNameBlocklistService.refresh();
      return sendSuccess(res, businessNameBlocklistService.getBlocklist());
    } catch (error) {
      return next(error);
    }
  },

  async updateBusiness(req, res, next) {
    try {
      const business = await settingsService.updateBusiness(req.body);
      return sendSuccess(res, business);
    } catch (error) {
      return next(error);
    }
  },

  async updateAutomation(req, res, next) {
    try {
      const automation = await settingsService.updateAutomation(req.body);
      return sendSuccess(res, automation);
    } catch (error) {
      return next(error);
    }
  },
};
