import { prisma } from '../utils/prisma.js';

const activeUserWhere = { deletedAt: null, isActive: true };

const publicSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  isActive: true,
  createdAt: true,
};

export const userRepository = {
  findByEmail(email) {
    return prisma.user.findFirst({
      where: {
        email,
        deletedAt: null,
      },
    });
  },

  findActiveById(id) {
    return prisma.user.findFirst({
      where: {
        id,
        ...activeUserWhere,
      },
      select: publicSelect,
    });
  },

  findById(id) {
    return prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: publicSelect,
    });
  },

  findAll({ includeInactive = false } = {}) {
    return prisma.user.findMany({
      where: {
        deletedAt: null,
        ...(includeInactive ? {} : { isActive: true }),
      },
      select: publicSelect,
      orderBy: { name: 'asc' },
    });
  },

  create(data) {
    return prisma.user.create({
      data,
      select: publicSelect,
    });
  },

  update(id, data) {
    return prisma.user.updateMany({
      where: { id, deletedAt: null },
      data,
    }).then(async (result) => {
      if (result.count === 0) return null;
      return this.findById(id);
    });
  },

  softDelete(id) {
    return prisma.user.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date(), isActive: false },
    }).then((result) => result.count > 0);
  },

  updatePassword(id, passwordHash) {
    return prisma.user.update({
      where: { id },
      data: { passwordHash },
    });
  },
};
