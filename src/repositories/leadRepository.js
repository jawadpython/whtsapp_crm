import { prisma } from '../utils/prisma.js';

const activeLeadWhere = { deletedAt: null };

const buildWhereClause = (filters = {}) => {
  const where = { ...activeLeadWhere };

  if (filters.status) {
    where.status = filters.status;
  }

  if (filters.assignedToId) {
    where.assignedToId = filters.assignedToId;
  }

  if (filters.unassigned === true || filters.unassigned === 'true') {
    where.assignedToId = null;
  }

  if (filters.source) {
    where.source = filters.source;
  }

  if (filters.labelId) {
    where.labels = {
      some: { labelId: filters.labelId },
    };
  }

  if (filters.unreadOnly) {
    where.messages = {
      some: {
        direction: 'INBOUND',
        isRead: false,
        deletedAt: null,
      },
    };
  }

  if (filters.q) {
    where.OR = [
      { phone: { contains: filters.q } },
      { name: { contains: filters.q } },
      { email: { contains: filters.q } },
      { company: { contains: filters.q } },
    ];
  }

  return where;
};

export const buildLeadWhere = buildWhereClause;

const assigneeSelect = {
  id: true,
  name: true,
  email: true,
};

const labelInclude = {
  labels: {
    include: {
      label: true,
    },
  },
};

const countInclude = {
  _count: {
    select: {
      messages: { where: { deletedAt: null } },
      notes: { where: { deletedAt: null } },
      activities: { where: { deletedAt: null } },
    },
  },
};

const unreadCountSelect = {
  messages: {
    where: {
      direction: 'INBOUND',
      isRead: false,
      deletedAt: null,
    },
    select: { id: true },
    take: 1,
  },
};

export const leadRepository = {
  findByPhone(phone) {
    return prisma.lead.findFirst({
      where: {
        phone,
        ...activeLeadWhere,
      },
    });
  },

  countByStatus(status) {
    return prisma.lead.count({
      where: {
        status,
        ...activeLeadWhere,
      },
    });
  },

  findById(id) {
    return prisma.lead.findFirst({
      where: {
        id,
        ...activeLeadWhere,
      },
      include: {
        assignedTo: { select: assigneeSelect },
        replySession: {
          select: {
            id: true,
            sessionKey: true,
            displayName: true,
            phoneNumber: true,
            status: true,
          },
        },
        ...labelInclude,
        ...countInclude,
      },
    });
  },

  findMany({ filters = {}, skip = 0, take = 20, orderBy = { lastMessageAt: 'desc' } } = {}) {
    const where = buildWhereClause(filters);

    return Promise.all([
      prisma.lead.findMany({
        where,
        skip,
        take,
        orderBy,
        include: {
          assignedTo: { select: assigneeSelect },
          ...labelInclude,
          _count: {
            select: {
              messages: {
                where: {
                  direction: 'INBOUND',
                  isRead: false,
                  deletedAt: null,
                },
              },
              notes: { where: { deletedAt: null } },
            },
          },
        },
      }),
      prisma.lead.count({ where }),
    ]).then(([items, total]) => ({ items, total }));
  },

  findPipeline() {
    return prisma.lead.findMany({
      where: activeLeadWhere,
      orderBy: { lastMessageAt: 'desc' },
      include: {
        assignedTo: { select: assigneeSelect },
        ...labelInclude,
        _count: {
          select: {
            messages: {
              where: {
                direction: 'INBOUND',
                isRead: false,
                deletedAt: null,
              },
            },
          },
        },
      },
    });
  },

  findInbox({ filters = {}, skip = 0, take = 30 } = {}) {
    return this.findMany({
      filters,
      skip,
      take,
      orderBy: { lastMessageAt: 'desc' },
    });
  },

  create(data) {
    return prisma.lead.create({
      data,
      include: {
        assignedTo: { select: assigneeSelect },
        ...labelInclude,
      },
    });
  },

  update(id, data) {
    return prisma.lead.updateMany({
      where: { id, deletedAt: null },
      data,
    }).then(async (result) => {
      if (result.count === 0) {
        return null;
      }

      return prisma.lead.findFirst({
        where: { id, deletedAt: null },
        include: {
          assignedTo: { select: assigneeSelect },
          replySession: {
            select: {
              id: true,
              sessionKey: true,
              displayName: true,
              phoneNumber: true,
              status: true,
            },
          },
          ...labelInclude,
          ...countInclude,
        },
      });
    });
  },

  updateLastMessageAt(id, lastMessageAt) {
    return prisma.lead.updateMany({
      where: { id, deletedAt: null },
      data: { lastMessageAt },
    }).then((result) => {
      if (result.count === 0) {
        return null;
      }

      return prisma.lead.findFirst({ where: { id, deletedAt: null } });
    });
  },

  clearLastMessageAtForAll() {
    return prisma.lead.updateMany({
      where: { deletedAt: null },
      data: { lastMessageAt: null },
    });
  },

  findAllForNameRepair() {
    return prisma.lead.findMany({
      where: activeLeadWhere,
      select: {
        id: true,
        name: true,
        phone: true,
      },
    });
  },

  async softDelete(id) {
    const lead = await prisma.lead.findFirst({
      where: { id, deletedAt: null },
    });

    if (!lead) {
      return null;
    }

    return prisma.lead.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        phone: `${lead.phone}__deleted__${id}`,
      },
    });
  },
};
