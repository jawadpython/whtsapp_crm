import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { messageRepository } from '../repositories/messageRepository.js';
import { leadRepository } from '../repositories/leadRepository.js';
import { activityService } from './activityService.js';
import { leadService } from './leadService.js';
import { whatsappService } from './whatsappService.js';
import { automationService } from './automationService.js';
import { AppError } from '../utils/AppError.js';
import { eventBus } from '../utils/eventBus.js';
import { ACTIVITY_TYPES, CRM_EVENT_TYPES, ERROR_CODES } from '../utils/constants.js';
import {
  extractPhoneFromChatId,
  isPlaceholderLeadPhone,
  normalizePhone,
  resolvePhoneFromContact,
} from '../utils/phoneNormalizer.js';
import { pickContactName } from '../utils/contactName.js';
import {
  extractDisplayBody,
  isDisplayableWhatsAppMessage,
  isPlaceholderMediaBody,
  messageHasMedia,
  resolveStoredMessageBody,
} from '../utils/whatsappMessageContent.js';
import { logger } from '../utils/logger.js';
import { withTimeout } from '../utils/withTimeout.js';

const processingWhatsAppMessageIds = new Set();

const ensureMediaDirectory = async (leadId) => {
  const directory = path.resolve(env.WHATSAPP_MEDIA_PATH, String(leadId));
  await fs.mkdir(directory, { recursive: true });
  return directory;
};

const buildMediaFilename = (whatsappMessageId, mimetype) => {
  const extension = mimetype?.split('/')[1]?.split(';')[0] ?? 'bin';
  const safeId = whatsappMessageId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${safeId}.${extension}`;
};

const saveMedia = async (leadId, whatsappMessageId, media) => {
  if (!media?.data) {
    return null;
  }

  const directory = await ensureMediaDirectory(leadId);
  const filename = buildMediaFilename(whatsappMessageId, media.mimetype);
  const filePath = path.join(directory, filename);
  const buffer = Buffer.from(media.data, 'base64');

  if (!buffer.length) {
    return null;
  }

  await fs.writeFile(filePath, buffer);

  return `/${path.relative(process.cwd(), filePath).replace(/\\/g, '/')}`;
};

const resolveMediaBody = (whatsappMessage, mediaType, existingBody = null) =>
  resolveStoredMessageBody(whatsappMessage, mediaType, existingBody);

const tryReloadWhatsAppMessage = async (whatsappMessage) => {
  if (typeof whatsappMessage?.reload !== 'function') {
    return whatsappMessage;
  }

  if (extractDisplayBody(whatsappMessage) || messageHasMedia(whatsappMessage)) {
    return whatsappMessage;
  }

  try {
    const reloaded = await withTimeout(
      whatsappMessage.reload(),
      env.WHATSAPP_HISTORY_MESSAGE_TIMEOUT_MS,
      'WhatsApp message reload',
    );
    return reloaded ?? whatsappMessage;
  } catch (error) {
    logger.debug('WhatsApp message reload skipped', { error: error.message });
    return whatsappMessage;
  }
};

const extractMediaFromWhatsAppMessage = async (whatsappMessage, leadId) => {
  if (!messageHasMedia(whatsappMessage)) {
    return null;
  }

  const mediaType = whatsappMessage.type ?? null;
  const media = await withTimeout(
    whatsappMessage.downloadMedia(),
    env.WHATSAPP_PROTOCOL_TIMEOUT_MS,
    'WhatsApp media download',
  );

  if (!media) {
    return { mediaType, mediaUrl: null, body: resolveMediaBody(whatsappMessage, mediaType) };
  }

  const whatsappMessageId = whatsappMessage.id?._serialized ?? whatsappMessage.id?.id;
  const mediaUrl = await saveMedia(leadId, whatsappMessageId, media);

  return {
    mediaType,
    mediaUrl,
    body: resolveMediaBody(whatsappMessage, mediaType),
  };
};

const mediaBackfillDelay = () =>
  new Promise((resolve) => {
    setTimeout(resolve, env.WHATSAPP_HISTORY_CHAT_DELAY_MS || 200);
  });

const MEDIA_UNAVAILABLE_MARKER = '__unavailable__';

const buildPagination = (page, limit, total) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit) || 1,
});

const readWhatsAppContactFields = async (whatsappMessage) => {
  try {
    const contact = await whatsappMessage.getContact();

    return {
      pushname: contact?.pushname,
      shortName: contact?.shortName,
      name: contact?.name,
    };
  } catch {
    return {};
  }
};

const resolveSender = async (whatsappMessage) => {
  const chatId = whatsappMessage.fromMe ? whatsappMessage.to : whatsappMessage.from;

  if (whatsappMessage.fromMe) {
    if (!chatId) {
      return { phone: null, name: null };
    }

    try {
      return {
        phone: extractPhoneFromChatId(chatId),
        name: null,
      };
    } catch {
      return { phone: null, name: null };
    }
  }

  const client = whatsappMessage.client;

  if (client && chatId) {
    try {
      const results = await client.getContactLidAndPhone(chatId);
      const entry = Array.isArray(results) ? results[0] : results;

      if (entry?.pn) {
        const phone = resolvePhoneFromContact(entry.pn);

        if (phone) {
          const fields = await readWhatsAppContactFields(whatsappMessage);

          return {
            phone,
            name: pickContactName([fields.pushname, fields.shortName, fields.name], phone),
          };
        }
      }
    } catch (error) {
      logger.debug('getContactLidAndPhone failed for message', {
        chatId,
        error: error.message,
      });
    }
  }

  try {
    const contact = await whatsappMessage.getContact();
    const fields = {
      pushname: contact?.pushname,
      shortName: contact?.shortName,
      name: contact?.name,
    };

    const phoneFromContact = resolvePhoneFromContact(contact?.number);

    if (phoneFromContact) {
      return {
        phone: phoneFromContact,
        name: pickContactName([fields.pushname, fields.shortName, fields.name], phoneFromContact),
      };
    }

    const phoneFromId = resolvePhoneFromContact(contact?.id?._serialized);

    if (phoneFromId) {
      return {
        phone: phoneFromId,
        name: pickContactName([fields.pushname, fields.shortName, fields.name], phoneFromId),
      };
    }
  } catch (error) {
    logger.warn('WhatsApp getContact failed, falling back to chat id', {
      chatId,
      error: error.message,
    });
  }

  try {
    const phone = extractPhoneFromChatId(chatId);
    const fields = await readWhatsAppContactFields(whatsappMessage);

    return {
      phone,
      name: pickContactName([fields.pushname, fields.shortName, fields.name], phone),
    };
  } catch {
    return { phone: null, name: null };
  }
};

export const messageService = {
  async getLeadMessages(leadId, { page, limit, whatsappSessionId } = {}) {
    const lead = await leadRepository.findById(leadId);

    if (!lead) {
      throw new AppError('Lead not found', 404, ERROR_CODES.NOT_FOUND);
    }

    const skip = (page - 1) * limit;
    const { items, total } = await messageRepository.findByLeadId(leadId, {
      skip,
      take: limit,
      whatsappSessionId,
    });

    return {
      items,
      meta: buildPagination(page, limit, total),
    };
  },

  async markLeadAsRead(leadId, whatsappSessionId) {
    const lead = await leadRepository.findById(leadId);

    if (!lead) {
      throw new AppError('Lead not found', 404, ERROR_CODES.NOT_FOUND);
    }

    if (whatsappSessionId !== undefined) {
      await messageRepository.markLeadSessionAsRead(leadId, whatsappSessionId);
    } else {
      await messageRepository.markLeadAsRead(leadId);
    }

    return { leadId, read: true, whatsappSessionId };
  },

  async sendToLead(leadId, body, userId, options = {}) {
    const lead = await leadRepository.findById(leadId);

    if (!lead) {
      throw new AppError('Lead not found', 404, ERROR_CODES.NOT_FOUND);
    }

    const sessionId = options.replySessionId ?? lead.replySessionId ?? null;
    const sentMessage = await whatsappService.sendTextMessage(lead.phone, body, sessionId);
    const whatsappSessionId =
      sentMessage.__crmSessionId ?? sessionId ?? options.whatsappSessionId ?? null;

    const result = await this.handleWhatsAppMessage(sentMessage, {
      contactContext: { phone: lead.phone, name: null },
      skipActivity: false,
      whatsappSessionId,
    });

    if (!result.processed && result.reason !== 'duplicate_message') {
      logger.warn('WhatsApp message sent but CRM storage incomplete', {
        leadId: lead.id,
        phone: lead.phone,
        reason: result.reason,
      });
    }

    if (whatsappSessionId && !lead.replySessionId) {
      await leadService.setReplySession(lead.id, whatsappSessionId);
    }

    if (userId) {
      await activityService.log({
        leadId: lead.id,
        userId,
        type: ACTIVITY_TYPES.MESSAGE_SENT,
        description: `Message sent to ${lead.phone} from CRM`,
        metadata: { messageId: result.messageId, whatsappSessionId },
      });
    }

    return result;
  },

  async handleWhatsAppMessage(whatsappMessage, options = {}) {
    const {
      contactContext = null,
      skipMedia = false,
      skipActivity = false,
      skipEvents = false,
      whatsappSessionId = null,
    } = options;
    const chatId = whatsappMessage.fromMe ? whatsappMessage.to : whatsappMessage.from;

    if (!chatId) {
      return { processed: false, reason: 'missing_chat_id' };
    }

    if (chatId.endsWith('@g.us')) {
      return { processed: false, reason: 'group_skipped' };
    }

    if (chatId === 'status@broadcast') {
      return { processed: false, reason: 'status_broadcast_skipped' };
    }

    const whatsappMessageId = whatsappMessage.id?._serialized ?? whatsappMessage.id?.id;

    if (!whatsappMessageId) {
      logger.warn('WhatsApp message missing id', { chatId });
      return { processed: false, reason: 'missing_message_id' };
    }

    if (processingWhatsAppMessageIds.has(whatsappMessageId)) {
      return { processed: false, reason: 'in_flight' };
    }

    processingWhatsAppMessageIds.add(whatsappMessageId);

    try {
      const existingMessage = await messageRepository.findByWhatsappMessageId(whatsappMessageId);

      if (existingMessage) {
        const hasStoredMedia =
          existingMessage.mediaUrl &&
          existingMessage.mediaUrl !== MEDIA_UNAVAILABLE_MARKER &&
          !String(existingMessage.mediaUrl).startsWith('__');

        const needsMedia =
          !skipMedia && messageHasMedia(whatsappMessage) && !hasStoredMedia;

        if (needsMedia) {
          const attached = await this.attachMediaToMessage(whatsappMessage, existingMessage);

          if (attached) {
            return {
              processed: true,
              reason: 'media_backfilled',
              messageId: existingMessage.id,
              leadId: existingMessage.leadId,
            };
          }
        }

        const refreshedBody = extractDisplayBody(whatsappMessage);

        if (!existingMessage.body && refreshedBody) {
          await messageRepository.updateMedia(existingMessage.id, { body: refreshedBody });

          return {
            processed: true,
            reason: 'body_backfilled',
            messageId: existingMessage.id,
            leadId: existingMessage.leadId,
          };
        }

        return { processed: false, reason: 'duplicate_message', messageId: existingMessage.id };
      }

      let workingMessage = whatsappMessage;
      const isHistoryImport = skipActivity && skipEvents;

      if (!isHistoryImport) {
        workingMessage = await tryReloadWhatsAppMessage(whatsappMessage);
      }

      if (!isDisplayableWhatsAppMessage(workingMessage)) {
        return { processed: false, reason: 'non_display_message' };
      }

      const direction = whatsappMessage.fromMe ? 'OUTBOUND' : 'INBOUND';
      const resolved = contactContext
        ? { phone: contactContext.phone, name: contactContext.name }
        : await resolveSender(whatsappMessage);

      let phone;

      try {
        phone = normalizePhone(resolved.phone);
      } catch {
        return { processed: false, reason: 'invalid_phone' };
      }

      if (isPlaceholderLeadPhone(phone)) {
        return { processed: false, reason: 'unresolved_contact' };
      }

      const contactName = direction === 'INBOUND' ? resolved.name : null;
      const messageTimestamp = new Date((whatsappMessage.timestamp ?? Date.now() / 1000) * 1000);

      const { lead, isNew } = await leadService.findOrCreateByPhone(phone, contactName, {
        replySessionId: whatsappSessionId,
        skipLeadActivity: isHistoryImport,
      });

      if (!lead) {
        return { processed: false, reason: 'lead_unavailable' };
      }

      let body = extractDisplayBody(workingMessage);
      let mediaType = null;
      let mediaUrl = null;

      if (messageHasMedia(workingMessage)) {
        mediaType = workingMessage.type ?? null;

        if (!skipMedia) {
          try {
            const mediaResult = await extractMediaFromWhatsAppMessage(workingMessage, lead.id);

            if (mediaResult) {
              mediaType = mediaResult.mediaType ?? mediaType;
              mediaUrl = mediaResult.mediaUrl;
              body = mediaResult.body ?? body;
            }
          } catch (error) {
            logger.error('Failed to download WhatsApp media', {
              whatsappMessageId,
              phone,
              error: error.message,
            });
          }
        }
      }

      if (!body && !mediaType) {
        return { processed: false, reason: 'empty_message' };
      }

      const message = await messageRepository.create({
      leadId: lead.id,
      whatsappMessageId,
      whatsappSessionId,
      direction,
      body,
      mediaType,
      mediaUrl,
      isRead: direction === 'OUTBOUND',
      messageTimestamp,
    });

    if (whatsappSessionId) {
      if (direction === 'INBOUND' && !lead.replySessionId) {
        await leadService.setReplySession(lead.id, whatsappSessionId);
      } else if (direction === 'OUTBOUND' && !lead.replySessionId) {
        await leadService.setReplySession(lead.id, whatsappSessionId);
      }
    }

    await leadService.touchLastMessage(lead.id, messageTimestamp, contactName);

    const refreshedLead = (await leadRepository.findById(lead.id)) ?? lead;

    const activityType =
      direction === 'INBOUND' ? ACTIVITY_TYPES.MESSAGE_RECEIVED : ACTIVITY_TYPES.MESSAGE_SENT;

    const activityDescription =
      direction === 'INBOUND'
        ? `Inbound WhatsApp message received from ${phone}`
        : `Outbound WhatsApp message sent to ${phone}`;

    if (!skipActivity) {
      await activityService.log({
        leadId: lead.id,
        type: activityType,
        description: activityDescription,
        metadata: {
          messageId: message.id,
          whatsappMessageId,
          isNewLead: isNew,
          hasMedia: Boolean(mediaUrl),
          direction,
        },
      });
    }

    if (direction === 'INBOUND' && !skipEvents) {
      setImmediate(() => {
        automationService.processInboundMessage({ lead: refreshedLead, message }).catch(() => {});
      });
    }

    if (!skipEvents) {
      eventBus.emitCrmEvent(CRM_EVENT_TYPES.MESSAGE_NEW, {
        leadId: refreshedLead.id,
        message,
        isNewLead: isNew,
      });

      if (isNew) {
        eventBus.emitCrmEvent(CRM_EVENT_TYPES.LEAD_CREATED, { lead: refreshedLead });
      } else {
        eventBus.emitCrmEvent(CRM_EVENT_TYPES.LEAD_UPDATED, { lead: refreshedLead });
      }
    }

    logger.info('WhatsApp message stored', {
      leadId: refreshedLead.id,
      messageId: message.id,
      phone,
      direction,
      isNewLead: isNew,
    });

    return {
      processed: true,
      leadId: lead.id,
      messageId: message.id,
      message,
      isNewLead: isNew,
      direction,
    };
    } catch (error) {
      if (error?.code === 'P2002') {
        const existingMessage = await messageRepository.findByWhatsappMessageId(whatsappMessageId);
        return {
          processed: false,
          reason: 'duplicate_message',
          messageId: existingMessage?.id ?? null,
        };
      }

      throw error;
    } finally {
      processingWhatsAppMessageIds.delete(whatsappMessageId);
    }
  },

  handleInboundWhatsAppMessage(whatsappMessage) {
    return this.handleWhatsAppMessage(whatsappMessage);
  },

  async attachMediaToMessage(whatsappMessage, existingMessage) {
    try {
      const mediaResult = await extractMediaFromWhatsAppMessage(
        whatsappMessage,
        existingMessage.leadId,
      );

      if (!mediaResult?.mediaUrl) {
        return null;
      }

      const updated = await messageRepository.updateMedia(existingMessage.id, {
        mediaUrl: mediaResult.mediaUrl,
        mediaType: mediaResult.mediaType ?? existingMessage.mediaType,
        body: resolveMediaBody(
          whatsappMessage,
          mediaResult.mediaType ?? existingMessage.mediaType,
          existingMessage.body,
        ),
      });

      return updated;
    } catch (error) {
      logger.warn('Failed to backfill WhatsApp media', {
        messageId: existingMessage.id,
        whatsappMessageId: existingMessage.whatsappMessageId,
        error: error.message,
      });
      return null;
    }
  },

  async syncMissingMediaForSession(
    client,
    whatsappSessionId = null,
    onProgress = null,
    shouldContinue = null,
  ) {
    const stats = {
      pending: 0,
      downloaded: 0,
      failed: 0,
      unavailable: 0,
      stoppedEarly: false,
    };

    const canContinue = () => (typeof shouldContinue === 'function' ? shouldContinue() : true);

    stats.pending = await messageRepository.countMissingMedia({ whatsappSessionId });

    while (canContinue()) {
      const batch = await messageRepository.findMissingMedia({
        whatsappSessionId,
        take: 15,
      });

      if (!batch.length) {
        break;
      }

      for (const record of batch) {
        if (!canContinue()) {
          stats.stoppedEarly = true;
          break;
        }

        onProgress?.({ ...stats, currentMessageId: record.id });

        try {
          const whatsappMessage = await withTimeout(
            client.getMessageById(record.whatsappMessageId),
            env.WHATSAPP_HISTORY_MESSAGE_TIMEOUT_MS,
            'WhatsApp getMessageById',
          );

          if (!whatsappMessage) {
            await messageRepository.updateMedia(record.id, { mediaUrl: MEDIA_UNAVAILABLE_MARKER });
            stats.unavailable += 1;
            continue;
          }

          if (!messageHasMedia(whatsappMessage)) {
            stats.failed += 1;
            continue;
          }

          const attached = await this.attachMediaToMessage(whatsappMessage, record);

          if (attached?.mediaUrl) {
            stats.downloaded += 1;
          } else {
            stats.failed += 1;
          }
        } catch (error) {
          stats.failed += 1;
          logger.warn('Media backfill failed for message', {
            messageId: record.id,
            whatsappMessageId: record.whatsappMessageId,
            error: error.message,
          });
        }

        await mediaBackfillDelay();
      }

      if (stats.stoppedEarly) {
        break;
      }
    }

    logger.info('WhatsApp media backfill completed', { whatsappSessionId, ...stats });

    return stats;
  },
};
