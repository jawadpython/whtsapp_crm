import { env } from './config/env.js';
import app from './app.js';
import { whatsappService } from './services/whatsappService.js';
import { businessNameBlocklistService } from './services/businessNameBlocklistService.js';
import { setBusinessNameChecker } from './utils/contactName.js';
import { logger } from './utils/logger.js';
import { connectDatabase, disconnectDatabase } from './utils/prisma.js';

setBusinessNameChecker((name) => businessNameBlocklistService.isBusinessOwnedName(name));

let server = null;
let isShuttingDown = false;

const delay = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const listenOnPort = (port) =>
  new Promise((resolve, reject) => {
    const httpServer = app.listen(port, () => {
      resolve(httpServer);
    });

    httpServer.on('error', (error) => {
      reject(error);
    });
  });

const startServer = async () => {
  await connectDatabase();
  await businessNameBlocklistService.refresh().catch((error) => {
    logger.warn('Failed to load business name blocklist', { error: error.message });
  });

  whatsappService.initializeAll().catch((error) => {
    logger.warn('WhatsApp accounts failed to start — will retry automatically', {
      error: error.message,
    });
  });

  const maxAttempts = 8;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      server = await listenOnPort(env.PORT);
      logger.info(`Server running on port ${env.PORT}`, {
        nodeEnv: env.NODE_ENV,
        port: env.PORT,
      });
      return;
    } catch (error) {
      if (error.code === 'EADDRINUSE' && attempt < maxAttempts) {
        logger.warn(`Port ${env.PORT} is busy — retrying (${attempt}/${maxAttempts})`);
        await delay(1000);
        continue;
      }

      logger.error('Server failed to start', { error: error.message, stack: error.stack });
      process.exit(1);
    }
  }
};

const shutdown = async (signal) => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  logger.info(`Received ${signal}. Starting graceful shutdown.`);

  const forceExitTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out. Forcing exit.');
    process.exit(0);
  }, 5000);

  forceExitTimer.unref();

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        });
      });
      server = null;
    }

    await whatsappService.destroy();
    await disconnectDatabase();
    logger.info('Graceful shutdown completed.');
    process.exit(0);
  } catch (error) {
    logger.error('Error during graceful shutdown', {
      error: error.message,
      stack: error.stack,
    });
    process.exit(1);
  }
};

process.on('SIGTERM', () => {
  shutdown('SIGTERM');
});

process.on('SIGINT', () => {
  shutdown('SIGINT');
});

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', {
    reason: reason instanceof Error ? reason.message : String(reason),
    stack: reason instanceof Error ? reason.stack : undefined,
  });
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', {
    error: error.message,
    stack: error.stack,
  });
  shutdown('uncaughtException');
});

startServer().catch((error) => {
  logger.error('Failed to bootstrap application', {
    error: error.message,
    stack: error.stack,
  });
  process.exit(1);
});
