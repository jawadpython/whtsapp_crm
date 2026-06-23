export const isLogoutDisconnectReason = (reason) => {
  const value = String(reason ?? '').toUpperCase();
  return value.includes('LOGOUT') || value.includes('UNPAIRED') || value.includes('UNAUTHORIZED');
};

export const isConflictDisconnectReason = (reason) => {
  const value = String(reason ?? '').toUpperCase();
  return value.includes('CONFLICT') || value.includes('TOS_BLOCK');
};

/** States where WhatsApp Web is still usable (same as whatsapp-web.js internals). */
export const isUsableWhatsAppState = (state) => {
  const value = String(state ?? '').toUpperCase();
  return ['CONNECTED', 'OPENING', 'PAIRING', 'TIMEOUT', 'CONFLICT'].includes(value);
};

export const shouldAttemptAutoReconnect = (reason) => !isLogoutDisconnectReason(reason);

export const shouldUseFullBrowserRecovery = (trigger) =>
  [
    'manual',
    'initialize_failure',
    'connecting_stale',
    'auth_failure',
    'browser_lock',
  ].includes(trigger);

export const shouldTrySoftReconnect = (trigger) =>
  ['disconnected', 'health_check', 'send_failed', 'send_attempt', 'history_sync'].includes(trigger);
