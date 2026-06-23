import { AppError } from './AppError.js';
import { ERROR_CODES } from './constants.js';

export const extractPhoneFromChatId = (chatId) => {
  if (!chatId || typeof chatId !== 'string') {
    throw new AppError('Invalid WhatsApp chat id', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  const [userPart, suffix] = chatId.split('@');

  if (!userPart) {
    throw new AppError('Invalid WhatsApp chat id', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  if (suffix === 'lid') {
    const digits = userPart.replace(/\D/g, '');
    if (digits.length >= 5) {
      return `+${digits}`;
    }
    return `+lid${userPart}`;
  }

  const digits = userPart.replace(/\D/g, '');

  if (!digits || digits.length < 8 || digits.length > 15) {
    throw new AppError('Invalid phone number from WhatsApp chat id', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  return `+${digits}`;
};

export const normalizePhone = (phone) => {
  if (!phone || typeof phone !== 'string') {
    throw new AppError('Phone number is required', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  const trimmed = phone.trim();

  if (trimmed.includes('@')) {
    return extractPhoneFromChatId(trimmed);
  }

  const digits = trimmed.replace(/\D/g, '');

  if (!digits || digits.length < 8 || digits.length > 15) {
    throw new AppError('Invalid phone number format', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  return `+${digits}`;
};

export const isPlaceholderLeadPhone = (phone) => {
  if (!phone || typeof phone !== 'string') {
    return true;
  }

  return phone.startsWith('+lid') || phone.includes('@');
};

export const resolvePhoneFromContact = (contactNumber) => {
  if (!contactNumber) {
    return null;
  }

  const cleaned = contactNumber
    .replace('@c.us', '')
    .replace('@s.whatsapp.net', '')
    .replace('@lid', '');
  const digits = cleaned.replace(/\D/g, '');

  if (digits.length >= 8 && digits.length <= 15) {
    return `+${digits}`;
  }

  return null;
};
