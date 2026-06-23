import { prisma } from '../utils/prisma.js';

const activeWhere = { deletedAt: null };

export const labelRepository = {
  findAll() {
    return prisma.label.findMany({
      where: activeWhere,
      orderBy: { name: 'asc' },
    });
  },

  findById(id) {
    return prisma.label.findFirst({
      where: { id, ...activeWhere },
    });
  },

  findByName(name) {
    return prisma.label.findFirst({
      where: { name, ...activeWhere },
    });
  },

  create(data) {
    return prisma.label.create({ data });
  },

  update(id, data) {
    return prisma.label.updateMany({
      where: { id, ...activeWhere },
      data,
    }).then(async (result) => {
      if (result.count === 0) return null;
      return this.findById(id);
    });
  },

  softDelete(id) {
    return prisma.label.updateMany({
      where: { id, ...activeWhere },
      data: { deletedAt: new Date() },
    }).then((result) => result.count > 0);
  },

  findByLeadId(leadId) {
    return prisma.leadLabel.findMany({
      where: { leadId },
      include: { label: true },
    });
  },

  addToLead(leadId, labelId) {
    return prisma.leadLabel.upsert({
      where: { leadId_labelId: { leadId, labelId } },
      create: { leadId, labelId },
      update: {},
      include: { label: true },
    });
  },

  removeFromLead(leadId, labelId) {
    return prisma.leadLabel.deleteMany({
      where: { leadId, labelId },
    }).then((result) => result.count > 0);
  },
};
