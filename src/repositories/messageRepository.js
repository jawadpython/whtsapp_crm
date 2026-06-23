import { prisma } from '../utils/prisma.js';

const activeMessageWhere = { deletedAt: null };
const activeLeadWhere = { deletedAt: null };

export const messageRepository = {
  findByWhatsappMessageId(whatsappMessageId) {
    return prisma.message.findFirst({
      where: {
        whatsappMessageId,
        ...activeMessageWhere,
      },
    });
  },

  create(data) {
    return prisma.message.create({ data });
  },

  updateMedia(id, data) {
    return prisma.message.update({
      where: { id },
      data,
    });
  },

  findMissingMedia({ whatsappSessionId = null, take = 40 } = {}) {
    const where = {
      mediaUrl: null,
      mediaType: { not: null },
      ...activeMessageWhere,
    };

    if (whatsappSessionId) {
      where.whatsappSessionId = whatsappSessionId;
    }

    return prisma.message.findMany({
      where,
      take,
      orderBy: { id: 'asc' },
    });
  },

  countMissingMedia({ whatsappSessionId = null } = {}) {
    const where = {
      mediaUrl: null,
      mediaType: { not: null },
      ...activeMessageWhere,
    };

    if (whatsappSessionId) {
      where.whatsappSessionId = whatsappSessionId;
    }

    return prisma.message.count({ where });
  },

  deleteAll() {
    return prisma.message.deleteMany({});
  },

  async findConversationThreads({
    leadWhere = {},
    whatsappSessionId = null,
    skip = 0,
    take = 30,
    unreadOnly = false,
  }) {
    const messageWhere = {
      deletedAt: null,
      lead: leadWhere,
    };

    if (whatsappSessionId) {
      messageWhere.whatsappSessionId = whatsappSessionId;
    }

    const groups = await prisma.message.groupBy({
      by: ['leadId', 'whatsappSessionId'],
      where: messageWhere,
      _max: { messageTimestamp: true },
    });

    groups.sort(
      (a, b) => new Date(b._max.messageTimestamp) - new Date(a._max.messageTimestamp),
    );

    let pageGroups = groups;

    if (unreadOnly) {
      const unreadGroups = [];

      for (const group of groups) {
        const unreadCount = await prisma.message.count({
          where: {
            leadId: group.leadId,
            whatsappSessionId: group.whatsappSessionId,
            direction: 'INBOUND',
            isRead: false,
            deletedAt: null,
          },
        });

        if (unreadCount > 0) {
          unreadGroups.push(group);
        }
      }

      pageGroups = unreadGroups;
    }

    const total = pageGroups.length;
    const slicedGroups = pageGroups.slice(skip, skip + take);

    const sessionSelect = {
      id: true,
      sessionKey: true,
      displayName: true,
      phoneNumber: true,
    };

    const items = await Promise.all(
      slicedGroups.map(async (group) => {
        const [lead, lastMessage, unreadCount] = await Promise.all([
          prisma.lead.findFirst({
            where: { id: group.leadId, deletedAt: null },
            include: {
              assignedTo: { select: { id: true, name: true, email: true } },
              labels: { include: { label: true } },
            },
          }),
          prisma.message.findFirst({
            where: {
              leadId: group.leadId,
              whatsappSessionId: group.whatsappSessionId,
              deletedAt: null,
            },
            orderBy: { messageTimestamp: 'desc' },
            include: { whatsappSession: { select: sessionSelect } },
          }),
          prisma.message.count({
            where: {
              leadId: group.leadId,
              whatsappSessionId: group.whatsappSessionId,
              direction: 'INBOUND',
              isRead: false,
              deletedAt: null,
            },
          }),
        ]);

        if (!lead) {
          return null;
        }

        return {
          leadId: lead.id,
          whatsappSessionId: group.whatsappSessionId,
          phone: lead.phone,
          name: lead.name,
          status: lead.status,
          assignedTo: lead.assignedTo,
          labels: lead.labels,
          lastMessageAt: group._max.messageTimestamp,
          lastMessage,
          unreadCount,
          whatsappSession: lastMessage?.whatsappSession ?? null,
        };
      }),
    );

    return {
      items: items.filter(Boolean),
      total,
    };
  },

  findByLeadId(leadId, { skip = 0, take = 20, whatsappSessionId } = {}) {
    const where = {
      leadId,
      ...activeMessageWhere,
    };

    if (whatsappSessionId !== undefined) {
      where.whatsappSessionId = whatsappSessionId;
    }

    return Promise.all([
      prisma.message.findMany({
        where,
        orderBy: { messageTimestamp: 'asc' },
        skip,
        take,
        include: {
          whatsappSession: {
            select: {
              id: true,
              displayName: true,
              phoneNumber: true,
              sessionKey: true,
            },
          },
        },
      }),
      prisma.message.count({ where }),
    ]).then(([items, total]) => ({ items, total }));
  },

  findRecent({ take = 10 } = {}) {
    return prisma.message.findMany({
      where: {
        ...activeMessageWhere,
        lead: activeLeadWhere,
      },
      orderBy: { messageTimestamp: 'desc' },
      take,
      include: {
        lead: {
          select: { id: true, phone: true, name: true, status: true },
        },
      },
    });
  },

  getLastMessageForLead(leadId) {
    return prisma.message.findFirst({
      where: { leadId, ...activeMessageWhere },
      orderBy: { messageTimestamp: 'desc' },
      include: {
        whatsappSession: {
          select: {
            id: true,
            displayName: true,
            phoneNumber: true,
            sessionKey: true,
          },
        },
      },
    });
  },

  countUnreadByLead(leadId) {
    return prisma.message.count({
      where: {
        leadId,
        direction: 'INBOUND',
        isRead: false,
        ...activeMessageWhere,
      },
    });
  },

  countTotalUnread() {
    return prisma.message.count({
      where: {
        direction: 'INBOUND',
        isRead: false,
        ...activeMessageWhere,
        lead: activeLeadWhere,
      },
    });
  },

  async countUnreadBySession() {
    const groups = await prisma.message.groupBy({
      by: ['whatsappSessionId'],
      where: {
        direction: 'INBOUND',
        isRead: false,
        ...activeMessageWhere,
        lead: activeLeadWhere,
      },
      _count: { id: true },
    });

    return groups.map((group) => ({
      whatsappSessionId: group.whatsappSessionId,
      count: group._count.id,
    }));
  },

  markLeadAsRead(leadId) {
    return prisma.message.updateMany({
      where: {
        leadId,
        direction: 'INBOUND',
        isRead: false,
        ...activeMessageWhere,
      },
      data: { isRead: true },
    });
  },

  markLeadSessionAsRead(leadId, whatsappSessionId) {
    const where = {
      leadId,
      direction: 'INBOUND',
      isRead: false,
      ...activeMessageWhere,
    };

    if (whatsappSessionId !== null && whatsappSessionId !== undefined) {
      where.whatsappSessionId = whatsappSessionId;
    }

    return prisma.message.updateMany({
      where,
      data: { isRead: true },
    });
  },
};
