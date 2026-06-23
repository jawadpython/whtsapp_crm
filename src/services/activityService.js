import { activityRepository } from '../repositories/activityRepository.js';
import { activityLogger, logger } from '../utils/logger.js';

export const activityService = {
  async log({ leadId = null, userId = null, type, description, metadata = null }) {
    try {
      const activity = await activityRepository.create({
        leadId,
        userId,
        type,
        description,
        metadata,
      });

      activityLogger.info(description, {
        activityId: activity.id,
        leadId,
        userId,
        type,
        metadata,
      });

      return activity;
    } catch (error) {
      logger.warn('Activity log failed', {
        type,
        description,
        error: error.message,
      });
      return null;
    }
  },
};
