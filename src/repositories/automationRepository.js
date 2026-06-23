import { prisma } from '../utils/prisma.js';

const activeWhere = { deletedAt: null };

export const automationRepository = {
  findAll({ activeOnly = false } = {}) {
    return prisma.automationRule.findMany({
      where: {
        ...activeWhere,
        ...(activeOnly ? { isActive: true } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
  },

  findById(id) {
    return prisma.automationRule.findFirst({
      where: { id, ...activeWhere },
    });
  },

  create(data) {
    return prisma.automationRule.create({ data });
  },

  update(id, data) {
    return prisma.automationRule.updateMany({
      where: { id, ...activeWhere },
      data,
    }).then(async (result) => {
      if (result.count === 0) return null;
      return this.findById(id);
    });
  },

  softDelete(id) {
    return prisma.automationRule.updateMany({
      where: { id, ...activeWhere },
      data: { deletedAt: new Date() },
    }).then((result) => result.count > 0);
  },
};
