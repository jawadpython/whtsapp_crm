import { prisma } from '../utils/prisma.js';

const activeWhere = { deletedAt: null };

export const pipelineStageRepository = {
  findAll({ activeOnly = false } = {}) {
    return prisma.pipelineStage.findMany({
      where: activeOnly ? { ...activeWhere, isActive: true } : activeWhere,
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
  },

  findById(id) {
    return prisma.pipelineStage.findFirst({
      where: { id, ...activeWhere },
    });
  },

  findByKey(key) {
    return prisma.pipelineStage.findFirst({
      where: { key, ...activeWhere },
    });
  },

  findDefault() {
    return prisma.pipelineStage.findFirst({
      where: { ...activeWhere, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
  },

  create(data) {
    return prisma.pipelineStage.create({ data });
  },

  update(id, data) {
    return prisma.pipelineStage
      .updateMany({
        where: { id, ...activeWhere },
        data,
      })
      .then(async (result) => {
        if (result.count === 0) return null;
        return this.findById(id);
      });
  },

  softDelete(id) {
    return prisma.pipelineStage
      .updateMany({
        where: { id, ...activeWhere },
        data: { deletedAt: new Date(), isActive: false },
      })
      .then((result) => result.count > 0);
  },

  countActive() {
    return prisma.pipelineStage.count({
      where: { ...activeWhere, isActive: true },
    });
  },
};
