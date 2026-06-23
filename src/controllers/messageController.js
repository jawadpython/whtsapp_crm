import { messageService } from '../services/messageService.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/constants.js';

const parseOptionalSessionId = (value) => {
  if (value === undefined) {
    return undefined;
  }

  if (value === 'null' || value === '') {
    return null;
  }

  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError('Invalid whatsappSessionId', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  return parsed;
};

export const messageController = {
  async getByLeadId(req, res, next) {
    try {
      const whatsappSessionId = parseOptionalSessionId(req.query.whatsappSessionId);

      const result = await messageService.getLeadMessages(req.params.id, {
        ...req.query,
        whatsappSessionId,
      });
      return sendSuccess(res, result.items, 200, result.meta);
    } catch (error) {
      return next(error);
    }
  },

  async sendToLead(req, res, next) {
    try {
      const result = await messageService.sendToLead(
        req.params.id,
        req.body.body,
        req.user.id,
        { replySessionId: req.body.replySessionId },
      );
      return sendSuccess(res, result, 201);
    } catch (error) {
      return next(error);
    }
  },

  async markLeadRead(req, res, next) {
    try {
      const whatsappSessionId = parseOptionalSessionId(req.query.whatsappSessionId);

      const result = await messageService.markLeadAsRead(req.params.id, whatsappSessionId);
      return sendSuccess(res, result);
    } catch (error) {
      return next(error);
    }
  },
};
