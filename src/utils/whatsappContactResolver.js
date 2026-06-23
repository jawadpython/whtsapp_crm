import { logger } from './logger.js';
import {
  extractPhoneFromChatId,
  isPlaceholderLeadPhone,
  normalizePhone,
  resolvePhoneFromContact,
} from './phoneNormalizer.js';
import { pickContactName } from './contactName.js';

const isDirectChat = (chatId) => {
  if (!chatId || typeof chatId !== 'string') {
    return false;
  }

  if (chatId.endsWith('@g.us')) {
    return false;
  }

  if (chatId === 'status@broadcast' || chatId.includes('@broadcast')) {
    return false;
  }

  if (chatId === '0@c.us') {
    return false;
  }

  return true;
};

const resolveFromLidApi = async (client, chatId) => {
  try {
    const results = await client.getContactLidAndPhone(chatId);
    const entry = Array.isArray(results) ? results[0] : results;

    if (entry?.pn) {
      const phone = resolvePhoneFromContact(entry.pn);

      if (phone) {
        return phone;
      }
    }
  } catch (error) {
    logger.debug('getContactLidAndPhone failed', { chatId, error: error.message });
  }

  return null;
};

const resolveFromContact = async (chat) => {
  try {
    const contact = await chat.getContact();
    const nameCandidates = [contact?.pushname, contact?.shortName, contact?.name];

    const phoneFromNumber = resolvePhoneFromContact(contact?.number);
    if (phoneFromNumber) {
      return {
        phone: phoneFromNumber,
        name: pickContactName(nameCandidates, phoneFromNumber),
      };
    }

    const phoneFromId = resolvePhoneFromContact(contact?.id?._serialized);
    if (phoneFromId) {
      return {
        phone: phoneFromId,
        name: pickContactName(nameCandidates, phoneFromId),
      };
    }
  } catch (error) {
    logger.debug('chat.getContact failed', {
      chatId: chat.id?._serialized,
      error: error.message,
    });
  }

  return null;
};

export const resolvePhoneFromChat = async (client, chat) => {
  const chatId = chat.id?._serialized;

  if (!isDirectChat(chatId)) {
    return null;
  }

  let name = null;

  const phoneFromLid = await resolveFromLidApi(client, chatId);

  if (phoneFromLid) {
    const contactResult = await resolveFromContact(chat);
    const normalizedPhone = normalizePhone(phoneFromLid);

    return {
      phone: normalizedPhone,
      name: pickContactName([contactResult?.name, chat.name], normalizedPhone),
      chatId,
    };
  }

  const contactResult = await resolveFromContact(chat);

  if (contactResult) {
    return {
      phone: normalizePhone(contactResult.phone),
      name: contactResult.name,
      chatId,
    };
  }

  if (chatId.endsWith('@c.us') || chatId.endsWith('@s.whatsapp.net')) {
    try {
      const phone = extractPhoneFromChatId(chatId);

      return {
        phone,
        name: pickContactName([chat.name], phone),
        chatId,
      };
    } catch {
      return null;
    }
  }

  logger.warn('Could not resolve real phone for chat', { chatId, chatName: chat.name });
  return null;
};
