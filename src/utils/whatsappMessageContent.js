const MEDIA_MESSAGE_TYPES = new Set([
  'audio',
  'ptt',
  'image',
  'video',
  'document',
  'sticker',
  'album',
]);

const SKIP_MESSAGE_TYPES = new Set([
  'ciphertext',
  'e2e_notification',
  'protocol',
  'notification',
  'notification_template',
  'broadcast_notification',
  'gp2',
  'group_notification',
  'call_log',
  'debug',
  'revoked',
  'reaction',
  'unknown',
]);

const TYPE_BODY_FALLBACKS = {
  location: 'Shared location',
  vcard: 'Shared contact',
  multi_vcard: 'Shared contacts',
  order: 'Order message',
  product: 'Product message',
  groups_v4_invite: 'Group invite',
  list: 'List message',
  list_response: 'List response',
  buttons_response: 'Button response',
  template_button_reply: 'Template reply',
  payment: 'Payment message',
  poll_creation: 'Poll',
  scheduled_event_creation: 'Scheduled event',
  interactive: 'Interactive message',
  native_flow: 'Interactive message',
  hsm: 'Template message',
};

export const isPlaceholderMediaBody = (body) => /^\[[^\]]+\]$/.test(String(body ?? '').trim());

export const messageHasMedia = (whatsappMessage) => {
  const type = String(whatsappMessage?.type ?? '').toLowerCase();
  return Boolean(whatsappMessage?.hasMedia) || MEDIA_MESSAGE_TYPES.has(type);
};

export const shouldSkipWhatsAppMessage = (whatsappMessage) => {
  const type = String(whatsappMessage?.type ?? '').toLowerCase();
  return SKIP_MESSAGE_TYPES.has(type);
};

export const extractDisplayBody = (whatsappMessage) => {
  const raw = String(whatsappMessage?.body ?? '').trim();

  if (raw && !isPlaceholderMediaBody(raw)) {
    return raw;
  }

  const type = String(whatsappMessage?.type ?? '').toLowerCase();

  if (TYPE_BODY_FALLBACKS[type]) {
    return TYPE_BODY_FALLBACKS[type];
  }

  if (type === 'location' && whatsappMessage?.location?.description) {
    return whatsappMessage.location.description.trim();
  }

  return null;
};

export const isDisplayableWhatsAppMessage = (whatsappMessage) => {
  if (shouldSkipWhatsAppMessage(whatsappMessage)) {
    return false;
  }

  if (extractDisplayBody(whatsappMessage)) {
    return true;
  }

  return messageHasMedia(whatsappMessage);
};

export const resolveStoredMessageBody = (whatsappMessage, mediaType, existingBody = null) => {
  const caption = extractDisplayBody(whatsappMessage);

  if (caption) {
    return caption;
  }

  if (existingBody && !isPlaceholderMediaBody(existingBody)) {
    return existingBody;
  }

  return null;
};

export const mediaTypeLabel = (mediaType) => {
  const type = String(mediaType ?? '').toLowerCase();

  return (
    {
      image: 'Image',
      sticker: 'Sticker',
      video: 'Video',
      audio: 'Voice message',
      ptt: 'Voice message',
      document: 'Document',
      album: 'Album',
    }[type] ?? 'Media'
  );
};
