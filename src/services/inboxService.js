import { buildLeadWhere } from '../repositories/leadRepository.js';
import { messageRepository } from '../repositories/messageRepository.js';

const buildPagination = (page, limit, total) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit) || 1,
});

const buildLeadFilters = (query) => ({
  q: query.q,
  status: query.status,
  labelId: query.labelId,
  unreadOnly: query.unreadOnly,
  unassigned: query.unassigned,
  assignedToId: query.mine ? query.userId : query.assignedToId,
});

export const inboxService = {
  async listConversations(query) {
    const { page, limit, whatsappSessionId } = query;
    const skip = (page - 1) * limit;
    const leadWhere = buildLeadWhere(buildLeadFilters(query));

    const { items, total } = await messageRepository.findConversationThreads({
      leadWhere,
      whatsappSessionId: whatsappSessionId ?? null,
      skip,
      take: limit,
      unreadOnly: Boolean(query.unreadOnly),
    });

    return {
      items,
      meta: buildPagination(page, limit, total),
    };
  },

  async getUnreadTotal() {
    return messageRepository.countTotalUnread();
  },

  async getUnreadBySession() {
    const [total, sessions] = await Promise.all([
      messageRepository.countTotalUnread(),
      messageRepository.countUnreadBySession(),
    ]);

    return { total, sessions };
  },
};
