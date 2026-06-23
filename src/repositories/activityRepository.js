import { prisma } from '../utils/prisma.js';

const activeActivityWhere = { deletedAt: null };
const activeLeadWhere = { deletedAt: null };

const activityInclude = {
  lead: {
    select: { id: true, phone: true, name: true },
  },
  user: {
    select: { id: true, name: true, email: true },
  },
};

export const activityRepository = {
  create(data) {
    return prisma.activity.create({ data });
  },

  findMany({ skip = 0, take = 20, type = null } = {}) {
    const where = {
      ...activeActivityWhere,
      OR: [{ leadId: null }, { lead: activeLeadWhere }],
    };

    if (type) {
      where.type = type;
    }

    return Promise.all([
      prisma.activity.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: activityInclude,
      }),
      prisma.activity.count({ where }),
    ]).then(([items, total]) => ({ items, total }));
  },

  findRecent({ skip = 0, take = 20 } = {}) {
    return prisma.activity.findMany({
      where: {
        ...activeActivityWhere,
        OR: [{ leadId: null }, { lead: activeLeadWhere }],
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: activityInclude,
    });
  },
};
