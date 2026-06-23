export const LEAD_STATUSES = Object.freeze([
  'NEW',
  'CONTACTED',
  'QUOTATION_SENT',
  'WON',
  'LOST',
]);

export const DEFAULT_PIPELINE_STAGES = Object.freeze([
  { key: 'NEW', name: 'New', color: '#1d4ed8', isWon: false, isLost: false },
  { key: 'CONTACTED', name: 'Contacted', color: '#0369a1', isWon: false, isLost: false },
  { key: 'QUOTATION_SENT', name: 'Quotation Sent', color: '#b45309', isWon: false, isLost: false },
  { key: 'WON', name: 'Won', color: '#15803d', isWon: true, isLost: false },
  { key: 'LOST', name: 'Lost', color: '#475569', isWon: false, isLost: true },
]);

export const MESSAGE_DIRECTIONS = Object.freeze(['INBOUND', 'OUTBOUND']);

export const USER_ROLES = Object.freeze(['ADMIN', 'MANAGER', 'AGENT']);

export const TASK_STATUSES = Object.freeze(['PENDING', 'COMPLETED', 'CANCELLED']);

export const TASK_PRIORITIES = Object.freeze(['LOW', 'MEDIUM', 'HIGH']);

export const AUTOMATION_TRIGGERS = Object.freeze([
  'NEW_MESSAGE',
  'KEYWORD',
  'AFTER_HOURS',
  'NO_REPLY',
]);

export const AUTOMATION_ACTIONS = Object.freeze([
  'SET_STATUS',
  'ADD_LABEL',
  'CREATE_TASK',
  'AUTO_REPLY',
]);

export const WHATSAPP_SESSION_STATUSES = Object.freeze([
  'DISCONNECTED',
  'QR_PENDING',
  'CONNECTING',
  'READY',
]);

export const CRM_EVENT_TYPES = Object.freeze({
  MESSAGE_NEW: 'message.new',
  LEAD_UPDATED: 'lead.updated',
  LEAD_CREATED: 'lead.created',
  TASK_UPDATED: 'task.updated',
  WHATSAPP_STATUS: 'whatsapp.status',
});

export const ACTIVITY_TYPES = Object.freeze({
  LEAD_CREATED: 'LEAD_CREATED',
  STATUS_CHANGED: 'STATUS_CHANGED',
  MESSAGE_RECEIVED: 'MESSAGE_RECEIVED',
  MESSAGE_SENT: 'MESSAGE_SENT',
  LEAD_UPDATED: 'LEAD_UPDATED',
  LEAD_DELETED: 'LEAD_DELETED',
  NOTE_ADDED: 'NOTE_ADDED',
  NOTE_UPDATED: 'NOTE_UPDATED',
  NOTE_DELETED: 'NOTE_DELETED',
  TASK_CREATED: 'TASK_CREATED',
  TASK_COMPLETED: 'TASK_COMPLETED',
  LABEL_ADDED: 'LABEL_ADDED',
  LABEL_REMOVED: 'LABEL_REMOVED',
  USER_CREATED: 'USER_CREATED',
  USER_LOGIN: 'USER_LOGIN',
  WHATSAPP_CONNECTED: 'WHATSAPP_CONNECTED',
  WHATSAPP_DISCONNECTED: 'WHATSAPP_DISCONNECTED',
  WHATSAPP_HISTORY_SYNCED: 'WHATSAPP_HISTORY_SYNCED',
});

export const ERROR_CODES = Object.freeze({
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
});

export const PAGINATION = Object.freeze({
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
});

export const WHATSAPP_RECONNECT_DELAYS_MS = Object.freeze([1000, 2000, 4000, 8000, 15000, 30000]);

export const WHATSAPP_CONNECTING_STALE_MS = 240000;

export const WHATSAPP_READY_AFTER_AUTH_MS = 120000;

export const WHATSAPP_SESSION_MONITOR_MS = 30000;

export const WHATSAPP_MANUAL_RECONNECT_COOLDOWN_MS = 30000;

export const DEFAULT_APP_SETTINGS = Object.freeze({
  business: {
    timezone: 'Africa/Casablanca',
    hoursStart: '09:00',
    hoursEnd: '18:00',
    days: [1, 2, 3, 4, 5],
    afterHoursAutoReply: false,
    afterHoursMessage:
      'Thanks for your message. We are currently closed and will reply during business hours.',
    companyName: 'Synet',
  },
  automation: {
    autoContactedOnReply: false,
    autoAssignEnabled: false,
  },
});
