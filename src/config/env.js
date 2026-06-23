import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

loadDotenv();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('12h'),
  JWT_COOKIE_NAME: z.string().default('crm_token'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  WHATSAPP_SESSION_PATH: z.string().default('./.wwebjs_auth'),
  WHATSAPP_SESSION_KEY: z.string().default('default'),
  WHATSAPP_MEDIA_PATH: z.string().default('./uploads/whatsapp'),
  WHATSAPP_RECONNECT_MAX_ATTEMPTS: z.coerce.number().int().positive().default(100),
  WHATSAPP_SEND_DELAY_MS: z.coerce.number().int().min(0).max(10000).default(1000),
  WHATSAPP_MAX_OUTBOUND_PER_MINUTE: z.coerce.number().int().min(1).max(60).default(20),
  WHATSAPP_HISTORY_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  WHATSAPP_HISTORY_LIMIT_PER_CHAT: z.coerce.number().int().min(1).max(5000).default(1000),
  WHATSAPP_HISTORY_DOWNLOAD_MEDIA: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  WHATSAPP_HISTORY_CHAT_DELAY_MS: z.coerce.number().int().min(0).max(5000).default(300),
  WHATSAPP_HISTORY_CHAT_TIMEOUT_MS: z.coerce.number().int().min(5000).max(600000).default(90000),
  WHATSAPP_HISTORY_MESSAGE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(15000),
  WHATSAPP_HISTORY_STALL_MS: z.coerce.number().int().min(60000).max(3600000).default(300000),
  WHATSAPP_HISTORY_CHECKPOINT_EVERY: z.coerce.number().int().min(1).max(100).default(10),
  WHATSAPP_INIT_TIMEOUT_MS: z.coerce.number().int().min(30000).max(600000).default(180000),
  WHATSAPP_READY_TIMEOUT_MS: z.coerce.number().int().min(30000).max(600000).default(120000),
  WHATSAPP_PROTOCOL_TIMEOUT_MS: z.coerce.number().int().min(30000).max(600000).default(180000),
  WHATSAPP_SESSION_START_DELAY_MS: z.coerce.number().int().min(0).max(60000).default(8000),
  WHATSAPP_HEALTH_FAILURE_STRIKES: z.coerce.number().int().min(1).max(10).default(3),
  WHATSAPP_KEEPALIVE_MS: z.coerce.number().int().min(60000).max(900000).default(180000),
  WHATSAPP_HISTORY_START_DELAY_MS: z.coerce.number().int().min(0).max(300000).default(30000),
  BUSINESS_TIMEZONE: z.string().default('Africa/Casablanca'),
  COMPANY_NAME: z.string().default('Synet'),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().min(8).optional(),
  ADMIN_NAME: z.string().optional(),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'verbose', 'debug']).default('info'),
  LOG_DIR: z.string().default('./logs'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const formatted = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  throw new Error(`Environment validation failed:\n${formatted}`);
}

export const env = Object.freeze(parsed.data);
