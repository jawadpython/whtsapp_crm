import { dashboardService } from '../services/dashboardService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const dashboardController = {
  async getStats(req, res, next) {
    try {
      const stats = await dashboardService.getStats(req.user.id);
      return sendSuccess(res, stats);
    } catch (error) {
      return next(error);
    }
  },

  async getRecentMessages(req, res, next) {
    try {
      const messages = await dashboardService.getRecentMessages(req.query.limit);
      return sendSuccess(res, messages);
    } catch (error) {
      return next(error);
    }
  },

  async getActivity(req, res, next) {
    try {
      const result = await dashboardService.getActivityTimeline(req.query);
      return sendSuccess(res, result.items, 200, result.meta);
    } catch (error) {
      return next(error);
    }
  },
};
