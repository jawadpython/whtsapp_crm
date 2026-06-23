import { env } from '../config/env.js';
import { activityService } from './activityService.js';
import { messageService } from './messageService.js';
import { ACTIVITY_TYPES } from '../utils/constants.js';
import { resolvePhoneFromChat } from '../utils/whatsappContactResolver.js';
import { logger } from '../utils/logger.js';
import { throwIfAborted, withTimeout } from '../utils/withTimeout.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const sortMessagesChronologically = (messages) =>
  [...messages].sort((a, b) => {
    const aTs = a.timestamp ?? 0;
    const bTs = b.timestamp ?? 0;
    return aTs - bTs;
  });

const isImportableChat = (chat) => {
  const chatId = chat?.id?._serialized;

  if (!chatId || chat.isGroup) {
    return false;
  }

  if (chatId === '0@c.us' || chatId === 'status@broadcast' || chatId.includes('@broadcast')) {
    return false;
  }

  return true;
};

export const whatsappHistoryService = {
  async syncAllChats(client, onProgress = null, options = {}) {
    const {
      whatsappSessionId = null,
      signal = null,
      startIndex = 0,
      onCheckpoint = null,
    } = options;

    const stats = {
      chatsTotal: 0,
      chatsProcessed: 0,
      chatsSkipped: 0,
      messagesImported: 0,
      messagesSkipped: 0,
      leadsCreated: 0,
      errors: 0,
      resumedFromIndex: startIndex,
    };
    const createdLeadIds = new Set();

    throwIfAborted(signal);

    const chats = await withTimeout(
      client.getChats(),
      env.WHATSAPP_HISTORY_CHAT_TIMEOUT_MS,
      'WhatsApp getChats',
    );

    const directChats = chats.filter(isImportableChat);
    stats.chatsTotal = directChats.length;

    logger.info('WhatsApp history sync started', {
      chatsTotal: stats.chatsTotal,
      startIndex,
      limitPerChat: env.WHATSAPP_HISTORY_LIMIT_PER_CHAT,
      whatsappSessionId,
    });

    onProgress?.({ ...stats });

    for (let index = startIndex; index < directChats.length; index += 1) {
      throwIfAborted(signal);

      const chat = directChats[index];
      const chatId = chat.id._serialized;

      try {
        const contact = await withTimeout(
          resolvePhoneFromChat(client, chat),
          env.WHATSAPP_HISTORY_CHAT_TIMEOUT_MS,
          `Resolve contact ${chatId}`,
        );

        if (!contact) {
          stats.chatsSkipped += 1;
          stats.chatsProcessed = index + 1;
          onProgress?.({ ...stats, currentChat: chatId, currentIndex: index });
          continue;
        }

        const fetchedMessages = await withTimeout(
          chat.fetchMessages({ limit: env.WHATSAPP_HISTORY_LIMIT_PER_CHAT }),
          env.WHATSAPP_HISTORY_CHAT_TIMEOUT_MS,
          `Fetch messages ${chatId}`,
        );

        const messages = sortMessagesChronologically(fetchedMessages);

        for (const message of messages) {
          throwIfAborted(signal);

          try {
            const result = await withTimeout(
              messageService.handleWhatsAppMessage(message, {
                contactContext: contact,
                skipMedia: true,
                skipActivity: true,
                skipEvents: true,
                whatsappSessionId,
              }),
              env.WHATSAPP_HISTORY_MESSAGE_TIMEOUT_MS,
              `Import message ${message.id?._serialized ?? 'unknown'}`,
            );

            if (result.processed) {
              stats.messagesImported += 1;

              if (result.isNewLead && result.leadId && !createdLeadIds.has(result.leadId)) {
                createdLeadIds.add(result.leadId);
                stats.leadsCreated += 1;
              }
            } else {
              stats.messagesSkipped += 1;
            }
          } catch (error) {
            stats.errors += 1;
            logger.warn('History message import failed', {
              chatId,
              error: error.message,
            });
          }
        }

        stats.chatsProcessed = index + 1;
        onProgress?.({
          ...stats,
          currentChat: chatId,
          currentPhone: contact.phone,
          currentIndex: index,
        });

        if (
          onCheckpoint &&
          (stats.chatsProcessed % env.WHATSAPP_HISTORY_CHECKPOINT_EVERY === 0 ||
            stats.chatsProcessed === stats.chatsTotal)
        ) {
          await onCheckpoint({ ...stats, currentIndex: index });
        }

        if (env.WHATSAPP_HISTORY_CHAT_DELAY_MS > 0) {
          await delay(env.WHATSAPP_HISTORY_CHAT_DELAY_MS);
        }
      } catch (error) {
        stats.errors += 1;
        stats.chatsProcessed = index + 1;
        logger.warn('History chat sync skipped', {
          chatId,
          index,
          error: error.message,
        });
        onProgress?.({ ...stats, currentChat: chatId, currentIndex: index });

        if (onCheckpoint) {
          await onCheckpoint({ ...stats, currentIndex: index, lastError: error.message });
        }
      }
    }

    await activityService.log({
      type: ACTIVITY_TYPES.WHATSAPP_HISTORY_SYNCED,
      description: `WhatsApp history synced: ${stats.messagesImported} messages, ${stats.leadsCreated} new leads from ${stats.chatsProcessed} chats`,
      metadata: stats,
    });

    logger.info('WhatsApp history sync completed', stats);

    return stats;
  },
};
