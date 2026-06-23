import { prisma } from '../utils/prisma.js';

const activeLeadWhere = { deletedAt: null };
const activeMessageWhere = { deletedAt: null };

export const dashboardRepository = {
  countLeads(where = activeLeadWhere) {
    return prisma.lead.count({ where });
  },

  countLeadsByStatus() {
    return prisma.lead.groupBy({
      by: ['status'],
      where: activeLeadWhere,
      _count: { status: true },
    });
  },

  countNewLeadsSince(date) {
    return prisma.lead.count({
      where: {
        ...activeLeadWhere,
        createdAt: { gte: date },
      },
    });
  },

  countUnreadMessages() {
    return prisma.message.count({
      where: {
        direction: 'INBOUND',
        isRead: false,
        ...activeMessageWhere,
        lead: activeLeadWhere,
      },
    });
  },

  getAvgFirstResponseTime() {
    return prisma.$queryRaw`
      SELECT AVG(
        (julianday(first_outbound.message_timestamp) - julianday(first_inbound.message_timestamp)) * 86400000
      ) as avgMs
      FROM (
        SELECT lead_id, MIN(message_timestamp) as message_timestamp
        FROM messages
        WHERE direction = 'INBOUND' AND deleted_at IS NULL
        GROUP BY lead_id
      ) first_inbound
      JOIN (
        SELECT lead_id, MIN(message_timestamp) as message_timestamp
        FROM messages
        WHERE direction = 'OUTBOUND' AND deleted_at IS NULL
        GROUP BY lead_id
      ) first_outbound ON first_inbound.lead_id = first_outbound.lead_id
      WHERE first_outbound.message_timestamp > first_inbound.message_timestamp
    `;
  },
};
