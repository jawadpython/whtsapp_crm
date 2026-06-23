import { inboxService } from '../services/inboxService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const inboxController = {
  async list(req, res, next) {
    try {
      const result = await inboxService.listConversations({
        ...req.query,
        userId: req.user.id,
      });
      return sendSuccess(res, result.items, 200, result.meta);
    } catch (error) {
      return next(error);
    }
  },

  async unreadCount(_req, res, next) {
    try {
      const count = await inboxService.getUnreadTotal();
      return sendSuccess(res, { count });
    } catch (error) {
      return next(error);
    }
  },

  async unreadBySession(_req, res, next) {
    try {
      const result = await inboxService.getUnreadBySession();
      return sendSuccess(res, result);
    } catch (error) {
      return next(error);
    }
  },
};
