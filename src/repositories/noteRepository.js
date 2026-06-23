import { prisma } from '../utils/prisma.js';

const activeWhere = { deletedAt: null };

const userSelect = { id: true, name: true, email: true };

export const noteRepository = {
  findByLeadId(leadId) {
    return prisma.leadNote.findMany({
      where: { leadId, ...activeWhere },
      orderBy: { createdAt: 'desc' },
      include: { user: { select: userSelect } },
    });
  },

  findById(id) {
    return prisma.leadNote.findFirst({
      where: { id, ...activeWhere },
      include: { user: { select: userSelect } },
    });
  },

  create(data) {
    return prisma.leadNote.create({
      data,
      include: { user: { select: userSelect } },
    });
  },

  update(id, content) {
    return prisma.leadNote.updateMany({
      where: { id, ...activeWhere },
      data: { content },
    }).then(async (result) => {
      if (result.count === 0) return null;
      return this.findById(id);
    });
  },

  softDelete(id) {
    return prisma.leadNote.updateMany({
      where: { id, ...activeWhere },
      data: { deletedAt: new Date() },
    }).then((result) => result.count > 0);
  },
};
