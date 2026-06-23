import { prisma } from '../utils/prisma.js';

const activeWhere = { deletedAt: null };

const userSelect = { id: true, name: true, email: true };

const leadSelect = {
  id: true,
  phone: true,
  name: true,
  status: true,
};

export const taskRepository = {
  findMany({ filters = {}, skip = 0, take = 20, orderBy = { dueAt: 'asc' } } = {}) {
    const where = { ...activeWhere };

    if (filters.status) where.status = filters.status;
    if (filters.assignedToId) where.assignedToId = filters.assignedToId;
    if (filters.leadId) where.leadId = filters.leadId;
    if (filters.overdue) {
      where.status = 'PENDING';
      where.dueAt = { lt: new Date() };
    }

    return Promise.all([
      prisma.task.findMany({
        where,
        skip,
        take,
        orderBy,
        include: {
          lead: { select: leadSelect },
          assignedTo: { select: userSelect },
          createdBy: { select: userSelect },
        },
      }),
      prisma.task.count({ where }),
    ]).then(([items, total]) => ({ items, total }));
  },

  findById(id) {
    return prisma.task.findFirst({
      where: { id, ...activeWhere },
      include: {
        lead: { select: leadSelect },
        assignedTo: { select: userSelect },
        createdBy: { select: userSelect },
      },
    });
  },

  create(data) {
    return prisma.task.create({
      data,
      include: {
        lead: { select: leadSelect },
        assignedTo: { select: userSelect },
        createdBy: { select: userSelect },
      },
    });
  },

  update(id, data) {
    return prisma.task.updateMany({
      where: { id, ...activeWhere },
      data,
    }).then(async (result) => {
      if (result.count === 0) return null;
      return this.findById(id);
    });
  },

  softDelete(id) {
    return prisma.task.updateMany({
      where: { id, ...activeWhere },
      data: { deletedAt: new Date() },
    }).then((result) => result.count > 0);
  },

  countOverdue(assignedToId = null) {
    const where = {
      ...activeWhere,
      status: 'PENDING',
      dueAt: { lt: new Date() },
    };

    if (assignedToId) {
      where.assignedToId = assignedToId;
    }

    return prisma.task.count({ where });
  },
};
