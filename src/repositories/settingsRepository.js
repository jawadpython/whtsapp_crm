import { prisma } from '../utils/prisma.js';

export const settingsRepository = {
  findByKey(key) {
    return prisma.appSetting.findUnique({ where: { key } });
  },

  upsert(key, value) {
    return prisma.appSetting.upsert({
      where: { key },
      create: { key, value },
      update: { value },
    });
  },

  findAll() {
    return prisma.appSetting.findMany();
  },
};
