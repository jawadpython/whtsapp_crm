import { prisma } from '../utils/prisma.js';

const activeWhere = { deletedAt: null };

export const templateRepository = {
  findAll({ activeOnly = false } = {}) {
    return prisma.messageTemplate.findMany({
      where: {
        ...activeWhere,
        ...(activeOnly ? { isActive: true } : {}),
      },
      orderBy: { title: 'asc' },
      include: {
        createdBy: { select: { id: true, name: true } },
      },
    });
  },

  findById(id) {
    return prisma.messageTemplate.findFirst({
      where: { id, ...activeWhere },
      include: {
        createdBy: { select: { id: true, name: true } },
      },
    });
  },

  create(data) {
    return prisma.messageTemplate.create({
      data,
      include: {
        createdBy: { select: { id: true, name: true } },
      },
    });
  },

  update(id, data) {
    return prisma.messageTemplate.updateMany({
      where: { id, ...activeWhere },
      data,
    }).then(async (result) => {
      if (result.count === 0) return null;
      return this.findById(id);
    });
  },

  softDelete(id) {
    return prisma.messageTemplate.updateMany({
      where: { id, ...activeWhere },
      data: { deletedAt: new Date() },
    }).then((result) => result.count > 0);
  },
};
