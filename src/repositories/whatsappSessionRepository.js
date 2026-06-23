import { prisma } from '../utils/prisma.js';

const activeSessionWhere = { deletedAt: null };

export const whatsappSessionRepository = {
  findAllActive() {
    return prisma.whatsAppSession.findMany({
      where: {
        isActive: true,
        ...activeSessionWhere,
      },
      orderBy: [{ createdAt: 'asc' }],
    });
  },

  findById(id) {
    return prisma.whatsAppSession.findFirst({
      where: {
        id,
        ...activeSessionWhere,
      },
    });
  },

  findBySessionKey(sessionKey) {
    return prisma.whatsAppSession.findFirst({
      where: {
        sessionKey,
        ...activeSessionWhere,
      },
    });
  },

  create(data) {
    return prisma.whatsAppSession.create({
      data: {
        sessionKey: data.sessionKey,
        displayName: data.displayName ?? null,
        status: data.status ?? 'DISCONNECTED',
        isActive: data.isActive ?? true,
        phoneNumber: data.phoneNumber ?? null,
        lastConnectedAt: data.lastConnectedAt ?? null,
        lastQrAt: data.lastQrAt ?? null,
        reconnectCount: data.reconnectCount ?? 0,
        metadata: data.metadata ?? null,
      },
    });
  },

  upsertBySessionKey(sessionKey, data = {}) {
    return prisma.whatsAppSession.upsert({
      where: { sessionKey },
      create: {
        sessionKey,
        displayName: data.displayName ?? null,
        status: data.status ?? 'DISCONNECTED',
        isActive: data.isActive ?? true,
        phoneNumber: data.phoneNumber ?? null,
        lastConnectedAt: data.lastConnectedAt ?? null,
        lastQrAt: data.lastQrAt ?? null,
        reconnectCount: data.reconnectCount ?? 0,
        metadata: data.metadata ?? null,
      },
      update: {
        ...(data.displayName !== undefined && { displayName: data.displayName }),
        ...(data.status !== undefined && { status: data.status }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
        ...(data.phoneNumber !== undefined && { phoneNumber: data.phoneNumber }),
        ...(data.lastConnectedAt !== undefined && { lastConnectedAt: data.lastConnectedAt }),
        ...(data.lastQrAt !== undefined && { lastQrAt: data.lastQrAt }),
        ...(data.reconnectCount !== undefined && { reconnectCount: data.reconnectCount }),
        ...(data.metadata !== undefined && { metadata: data.metadata }),
      },
    });
  },

  updateBySessionKey(sessionKey, data) {
    return prisma.whatsAppSession.update({
      where: { sessionKey },
      data,
    });
  },

  async resetHistorySyncForAll() {
    const sessions = await this.findAllActive();
    const now = new Date();

    await Promise.all(
      sessions.map((session) => {
        const metadata =
          session.metadata && typeof session.metadata === 'object' && !Array.isArray(session.metadata)
            ? { ...session.metadata }
            : {};

        delete metadata.historySync;

        return prisma.whatsAppSession.update({
          where: { sessionKey: session.sessionKey },
          data: {
            metadata: Object.keys(metadata).length > 0 ? metadata : null,
            updatedAt: now,
          },
        });
      }),
    );

    return sessions.length;
  },
};
