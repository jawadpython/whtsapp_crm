import { reportsService } from '../services/reportsService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const reportsController = {
  async getSummary(_req, res, next) {
    try {
      const summary = await reportsService.getSummary();
      return sendSuccess(res, summary);
    } catch (error) {
      return next(error);
    }
  },
};
