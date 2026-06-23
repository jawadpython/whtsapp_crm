import { dashboardRepository } from '../repositories/dashboardRepository.js';
import { taskRepository } from '../repositories/taskRepository.js';
import { messageRepository } from '../repositories/messageRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import { pipelineStageService } from './pipelineStageService.js';
import { prisma } from '../utils/prisma.js';

const activeLeadWhere = { deletedAt: null };

export const reportsService = {
  async getSummary() {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [
      totalLeads,
      statusGroups,
      newLeads30d,
      unreadMessages,
      overdueTasks,
      avgResponse,
      users,
      stages,
    ] = await Promise.all([
      dashboardRepository.countLeads(),
      dashboardRepository.countLeadsByStatus(),
      dashboardRepository.countNewLeadsSince(thirtyDaysAgo),
      messageRepository.countTotalUnread(),
      taskRepository.countOverdue(),
      dashboardRepository.getAvgFirstResponseTime(),
      userRepository.findAll(),
      pipelineStageService.list({ activeOnly: true }),
    ]);

    const byStatus = stages.reduce((acc, stage) => {
      acc[stage.key] = 0;
      return acc;
    }, {});

    for (const row of statusGroups) {
      byStatus[row.status] = row._count.status;
    }

    const won = stages
      .filter((stage) => stage.isWon)
      .reduce((sum, stage) => sum + (byStatus[stage.key] ?? 0), 0);
    const lost = stages
      .filter((stage) => stage.isLost)
      .reduce((sum, stage) => sum + (byStatus[stage.key] ?? 0), 0);
    const closed = won + lost;
    const conversionRate = closed > 0 ? Math.round((won / closed) * 100) : 0;

    const agentStats = await Promise.all(
      users.map(async (user) => {
        const assignedLeads = await prisma.lead.count({
          where: { assignedToId: user.id, ...activeLeadWhere },
        });

        const messagesSent = await prisma.activity.count({
          where: {
            userId: user.id,
            type: 'MESSAGE_SENT',
            deletedAt: null,
            createdAt: { gte: thirtyDaysAgo },
          },
        });

        return {
          user,
          assignedLeads,
          messagesSent,
        };
      }),
    );

    const avgMs = Array.isArray(avgResponse) && avgResponse[0]?.avgMs
      ? Math.round(Number(avgResponse[0].avgMs))
      : null;

    return {
      totalLeads,
      newLeads30d,
      byStatus,
      stages,
      conversionRate,
      wonCount: won,
      lostCount: lost,
      unreadMessages,
      overdueTasks,
      avgFirstResponseMs: avgMs,
      avgFirstResponseMinutes: avgMs ? Math.round(avgMs / 60000) : null,
      agentStats,
    };
  },
};
