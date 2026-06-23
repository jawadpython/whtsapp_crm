import fs from 'node:fs';
import path from 'node:path';
import winston from 'winston';
import { env } from '../config/env.js';

const logDir = path.resolve(env.LOG_DIR);

if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

const { combine, timestamp, errors, json, printf, colorize } = winston.format;

const consoleFormat = combine(
  colorize({ all: true }),
  timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  errors({ stack: true }),
  printf(({ level, message, timestamp: ts, stack, ...meta }) => {
    const metaString = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
    return `${ts} [${level}]: ${stack ?? message}${metaString}`;
  }),
);

const fileFormat = combine(timestamp(), errors({ stack: true }), json());

const transports = [
  new winston.transports.Console({
    level: env.LOG_LEVEL,
    format: env.NODE_ENV === 'production' ? fileFormat : consoleFormat,
  }),
  new winston.transports.File({
    filename: path.join(logDir, 'error.log'),
    level: 'error',
    format: fileFormat,
    maxsize: 10 * 1024 * 1024,
    maxFiles: 5,
  }),
  new winston.transports.File({
    filename: path.join(logDir, 'combined.log'),
    level: env.LOG_LEVEL,
    format: fileFormat,
    maxsize: 10 * 1024 * 1024,
    maxFiles: 5,
  }),
  new winston.transports.File({
    filename: path.join(logDir, 'activity.log'),
    level: 'info',
    format: fileFormat,
    maxsize: 10 * 1024 * 1024,
    maxFiles: 5,
  }),
];

export const logger = winston.createLogger({
  level: env.LOG_LEVEL,
  defaultMeta: { service: 'whatsapp-lead-crm' },
  transports,
  exitOnError: false,
});

export const activityLogger = winston.createLogger({
  level: 'info',
  defaultMeta: { service: 'whatsapp-lead-crm', channel: 'activity' },
  transports: [
    new winston.transports.File({
      filename: path.join(logDir, 'activity.log'),
      format: fileFormat,
      maxsize: 10 * 1024 * 1024,
      maxFiles: 10,
    }),
  ],
  exitOnError: false,
});
