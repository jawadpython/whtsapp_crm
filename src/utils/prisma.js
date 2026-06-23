import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';
import { logger } from './logger.js';

const globalForPrisma = globalThis;

const prismaLogLevels =
  env.NODE_ENV === 'development' ? ['query', 'warn', 'error'] : ['warn', 'error'];

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: prismaLogLevels.map((level) => ({
      emit: 'event',
      level,
    })),
  });

if (env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

prisma.$on('query', (event) => {
  logger.debug('Prisma query', {
    query: event.query,
    durationMs: event.duration,
  });
});

prisma.$on('warn', (event) => {
  logger.warn('Prisma warning', { message: event.message });
});

prisma.$on('error', (event) => {
  logger.error('Prisma error', { message: event.message });
});

export const connectDatabase = async () => {
  await prisma.$connect();
  logger.info('Database connected');
};

export const disconnectDatabase = async () => {
  await prisma.$disconnect();
  logger.info('Database disconnected');
};
