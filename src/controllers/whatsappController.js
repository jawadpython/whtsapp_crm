import { whatsappService } from '../services/whatsappService.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { logger } from '../utils/logger.js';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/constants.js';

export const whatsappController = {
  async listSessions(_req, res, next) {
    try {
      const sessions = await whatsappService.listSessions();
      return sendSuccess(res, sessions);
    } catch (error) {
      return next(error);
    }
  },

  async createSession(req, res, next) {
    try {
      const record = await whatsappService.createSession({
        displayName: req.body.displayName,
      });
      const status = await whatsappService.getSessionStatus(record.sessionKey);
      return sendSuccess(res, status, 201);
    } catch (error) {
      return next(error);
    }
  },

  async getStatus(req, res, next) {
    try {
      const { sessionKey } = req.params;

      if (sessionKey) {
        const status = await whatsappService.getSessionStatus(sessionKey);
        return sendSuccess(res, status);
      }

      const sessions = await whatsappService.listSessions();
      return sendSuccess(res, sessions);
    } catch (error) {
      return next(error);
    }
  },

  async getQrCode(req, res, next) {
    try {
      const sessionKey = req.params.sessionKey;

      if (!sessionKey) {
        throw new AppError('Session key is required', 400, ERROR_CODES.VALIDATION_ERROR);
      }

      const qr = await whatsappService.getQrCode(sessionKey);
      return sendSuccess(res, qr ?? { qr: null, sessionKey });
    } catch (error) {
      return next(error);
    }
  },

  async syncHistory(req, res, next) {
    try {
      const sessionKey = req.params.sessionKey;

      if (!sessionKey) {
        throw new AppError('Session key is required', 400, ERROR_CODES.VALIDATION_ERROR);
      }

      const status = await whatsappService.syncChatHistory(sessionKey);
      return sendSuccess(res, status, 202);
    } catch (error) {
      return next(error);
    }
  },

  async syncMedia(req, res, next) {
    try {
      const sessionKey = req.params.sessionKey;

      if (!sessionKey) {
        throw new AppError('Session key is required', 400, ERROR_CODES.VALIDATION_ERROR);
      }

      const result = await whatsappService.syncMissingMedia(sessionKey);
      return sendSuccess(res, result, 202);
    } catch (error) {
      return next(error);
    }
  },

  async syncAllMedia(_req, res, next) {
    try {
      const result = await whatsappService.syncAllMissingMedia();
      return sendSuccess(res, result, 202);
    } catch (error) {
      return next(error);
    }
  },

  async clearAndReimport(_req, res, next) {
    try {
      const result = await whatsappService.clearAllMessagesAndReimport();
      const sessions = await whatsappService.listSessions();
      return sendSuccess(
        res,
        {
          ...result,
          sessions,
        },
        202,
      );
    } catch (error) {
      return next(error);
    }
  },

  async reconnect(req, res, next) {
    try {
      const sessionKey = req.params.sessionKey;

      if (!sessionKey) {
        throw new AppError('Session key is required', 400, ERROR_CODES.VALIDATION_ERROR);
      }

      whatsappService.forceReconnect(sessionKey).catch((error) => {
        logger.error('Manual WhatsApp reconnect failed', {
          sessionKey,
          error: error.message,
        });
      });

      const status = await whatsappService.getSessionStatus(sessionKey);
      return sendSuccess(res, status, 202);
    } catch (error) {
      return next(error);
    }
  },
};
