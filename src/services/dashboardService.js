import { activityRepository } from '../repositories/activityRepository.js';
import { dashboardRepository } from '../repositories/dashboardRepository.js';
import { messageRepository } from '../repositories/messageRepository.js';
import { taskRepository } from '../repositories/taskRepository.js';
import { pipelineStageService } from './pipelineStageService.js';

const NEW_LEADS_PERIOD_DAYS = 7;

const buildPagination = (page, limit, total) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit) || 1,
});

export const dashboardService = {
  async getStats(userId = null) {
    const periodStart = new Date();
    periodStart.setDate(periodStart.getDate() - NEW_LEADS_PERIOD_DAYS);

    const [totalLeads, newLeads, statusGroups, unreadMessages, overdueTasks, stages] =
      await Promise.all([
        dashboardRepository.countLeads(),
        dashboardRepository.countNewLeadsSince(periodStart),
        dashboardRepository.countLeadsByStatus(),
        messageRepository.countTotalUnread(),
        taskRepository.countOverdue(userId),
        pipelineStageService.list({ activeOnly: true }),
      ]);

    const byStatus = stages.reduce((acc, stage) => {
      acc[stage.key] = 0;
      return acc;
    }, {});

    for (const group of statusGroups) {
      byStatus[group.status] = group._count.status;
    }

    const wonCount = stages
      .filter((stage) => stage.isWon)
      .reduce((sum, stage) => sum + (byStatus[stage.key] ?? 0), 0);
    const lostCount = stages
      .filter((stage) => stage.isLost)
      .reduce((sum, stage) => sum + (byStatus[stage.key] ?? 0), 0);
    const closedCount = wonCount + lostCount;
    const conversionRate =
      closedCount > 0 ? Number(((wonCount / closedCount) * 100).toFixed(1)) : 0;

    return {
      totalLeads,
      newLeads,
      newLeadsPeriodDays: NEW_LEADS_PERIOD_DAYS,
      conversionRate,
      wonCount,
      lostCount,
      byStatus,
      stages,
      unreadMessages,
      overdueTasks,
    };
  },

  async getRecentMessages(limit) {
    return messageRepository.findRecent({ take: limit });
  },

  async getActivityTimeline({ page, limit }) {
    const skip = (page - 1) * limit;
    const { items, total } = await activityRepository.findMany({ skip, take: limit });

    return {
      items,
      meta: buildPagination(page, limit, total),
    };
  },
};
