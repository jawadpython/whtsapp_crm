import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import whatsappWeb from 'whatsapp-web.js';
import { whatsappSessionRepository } from '../repositories/whatsappSessionRepository.js';
import { messageRepository } from '../repositories/messageRepository.js';
import { leadRepository } from '../repositories/leadRepository.js';
import { env } from '../config/env.js';
import { activityService } from './activityService.js';
import { messageService } from './messageService.js';
import { whatsappHistoryService } from './whatsappHistoryService.js';
import {
  ACTIVITY_TYPES,
  CRM_EVENT_TYPES,
  WHATSAPP_CONNECTING_STALE_MS,
  WHATSAPP_RECONNECT_DELAYS_MS,
  WHATSAPP_SESSION_MONITOR_MS,
} from '../utils/constants.js';
import { AppError } from '../utils/AppError.js';
import {
  clearStaleBrowserLocks,
  getSessionDataDir,
  recoverBrowserSession,
} from '../utils/browserLock.js';
import { ERROR_CODES } from '../utils/constants.js';
import { eventBus } from '../utils/eventBus.js';
import { logger } from '../utils/logger.js';
import {
  shouldAttemptAutoReconnect,
  shouldTrySoftReconnect,
  shouldUseFullBrowserRecovery,
  isLogoutDisconnectReason,
  isUsableWhatsAppState,
} from '../utils/whatsappConnectionPolicy.js';
import { withTimeout } from '../utils/withTimeout.js';

const { Client, LocalAuth } = whatsappWeb;

const INIT_TIMEOUT_MS = env.WHATSAPP_INIT_TIMEOUT_MS;
const READY_TIMEOUT_MS = env.WHATSAPP_READY_TIMEOUT_MS;

class WhatsAppSessionClient {
  constructor({ sessionKey, sessionId = null, displayName = null }) {
    this.sessionKey = sessionKey;
    this.sessionId = sessionId;
    this.displayName = displayName;
    this.client = null;
    this.status = 'DISCONNECTED';
    this.qrCodeDataUrl = null;
    this.phoneNumber = null;
    this.isInitializing = false;
    this.isDestroying = false;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.reconnectExhausted = false;
    this.lastError = null;
    this.sessionRecord = null;
    this.historySyncStatus = 'idle';
    this.historySyncProgress = null;
    this.historySyncResult = null;
    this.isHistorySyncing = false;
    this.isMediaSyncing = false;
    this.historySyncAbortController = null;
    this.historySyncWatchdog = null;
    this.historySyncLastProgressAt = null;
    this.lastSendTimes = [];
    this.unhealthyRecoveryInFlight = false;
    this.connectingSince = null;
    this.reconnectScheduledAt = null;
    this.healthFailureStrikes = 0;
    this.lastReadyAt = null;
    this.keepaliveTimer = null;
    this.waState = null;
  }

  isSessionBusy() {
    return this.isInitializing || this.isHistorySyncing || this.isMediaSyncing || this.unhealthyRecoveryInFlight;
  }

  noteHealthy() {
    this.healthFailureStrikes = 0;
    this.lastReadyAt = Date.now();
  }

  clearKeepalive() {
    if (this.keepaliveTimer) {
      clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
  }

  startKeepalive() {
    this.clearKeepalive();

    this.keepaliveTimer = setInterval(() => {
      if (!this.client || this.status !== 'READY' || this.isSessionBusy()) {
        return;
      }

      Promise.resolve()
        .then(async () => {
          const state = await withTimeout(
            this.client.getState(),
            15000,
            'WhatsApp keepalive state',
          );

          this.waState = state;

          if (isUsableWhatsAppState(state)) {
            this.noteHealthy();
            return;
          }

          throw new Error(`WhatsApp socket state is ${state ?? 'unknown'}`);
        })
        .catch((error) => {
          this.healthFailureStrikes += 1;
          logger.warn('WhatsApp keepalive failed', {
            sessionKey: this.sessionKey,
            waState: this.waState,
            strikes: this.healthFailureStrikes,
            error: error.message,
          });

          if (
            this.healthFailureStrikes >= env.WHATSAPP_HEALTH_FAILURE_STRIKES &&
            !this.isSessionBusy()
          ) {
            this.handleUnhealthyClient('keepalive_failed');
          }
        });
    }, env.WHATSAPP_KEEPALIVE_MS);

    this.keepaliveTimer.unref();
  }

  setSessionRecord(record) {
    this.sessionRecord = record;
    this.sessionId = record?.id ?? this.sessionId;
    this.displayName = record?.displayName ?? this.displayName;
  }

  markConnecting() {
    if (!this.connectingSince) {
      this.connectingSince = Date.now();
    }
  }

  clearConnecting() {
    this.connectingSince = null;
  }

  waitForReady(client, timeoutMs = READY_TIMEOUT_MS) {
    if (this.status === 'READY' || this.status === 'QR_PENDING') {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        cleanup();
        reject(
          new Error(
            `WhatsApp did not become ready within ${timeoutMs}ms (last status: ${this.status})`,
          ),
        );
      }, timeoutMs);

      const onReady = () => {
        cleanup();
        resolve();
      };

      const onDisconnected = (reason) => {
        cleanup();
        reject(new Error(`WhatsApp disconnected before ready: ${reason}`));
      };

      const cleanup = () => {
        clearTimeout(timeout);
        client.removeListener('ready', onReady);
        client.removeListener('disconnected', onDisconnected);
      };

      client.once('ready', onReady);
      client.once('disconnected', onDisconnected);
    });
  }

  async forceStaleRecovery(trigger) {
    if (this.isDestroying) {
      return;
    }

    logger.warn('WhatsApp connection stale — forcing recovery', {
      trigger,
      status: this.status,
      connectingForMs: this.connectingSince ? Date.now() - this.connectingSince : null,
    });

    this.clearReconnectTimer();
    this.isInitializing = false;
    this.clearConnecting();
    this.lastError = 'Connection timed out. Retrying automatically...';

    await this.setStatus('DISCONNECTED', {
      metadata: { staleRecoveryTrigger: trigger },
    });

    await this.destroyClient();
    await recoverBrowserSession(this.getSessionDataDir());

    this.reconnectAttempts = Math.max(0, this.reconnectAttempts - 1);

    await this.reconnect(trigger).catch((error) => {
      logger.error('Stale recovery reconnect failed', { error: error.message });
    });
  }

  async runSessionHealthCheck() {
    if (this.isDestroying || this.isSessionBusy()) {
      return;
    }

    if (this.status === 'READY') {
      const socketOk = await this.checkWhatsAppSocketState();

      if (socketOk) {
        this.noteHealthy();
        return;
      }

      if (isUsableWhatsAppState(this.waState)) {
        this.noteHealthy();
        return;
      }

      this.healthFailureStrikes += 1;

      if (this.healthFailureStrikes < env.WHATSAPP_HEALTH_FAILURE_STRIKES) {
        logger.debug('WhatsApp health check strike (waiting before reconnect)', {
          sessionKey: this.sessionKey,
          strikes: this.healthFailureStrikes,
        });
        return;
      }

      this.healthFailureStrikes = 0;
      this.handleUnhealthyClient('health_check');
      return;
    }

    if (this.status === 'CONNECTING' && this.connectingSince) {
      const ageMs = Date.now() - this.connectingSince;
      const limitMs = this.isInitializing ? INIT_TIMEOUT_MS + 10000 : WHATSAPP_CONNECTING_STALE_MS;

      if (ageMs > limitMs) {
        await this.forceStaleRecovery('connecting_stale');
      }

      return;
    }

    if (
      this.status === 'DISCONNECTED' &&
      !this.reconnectTimer &&
      !this.reconnectExhausted &&
      !this.unhealthyRecoveryInFlight
    ) {
      this.scheduleReconnect('health_check_idle');
    }
  }

  async ensureDirectories() {
    const sessionPath = path.resolve(env.WHATSAPP_SESSION_PATH);
    const mediaPath = path.resolve(env.WHATSAPP_MEDIA_PATH);

    if (!fs.existsSync(sessionPath)) {
      fs.mkdirSync(sessionPath, { recursive: true });
    }

    if (!fs.existsSync(mediaPath)) {
      fs.mkdirSync(mediaPath, { recursive: true });
    }
  }

  async ensureSessionRecord() {
    this.sessionRecord = await whatsappSessionRepository.upsertBySessionKey(this.sessionKey, {
      status: 'DISCONNECTED',
      isActive: true,
      displayName: this.displayName,
    });

    return this.sessionRecord;
  }

  async updateSessionState(partial = {}) {
    const update = { ...partial };

    if (partial.metadata !== undefined) {
      const existingRecord =
        this.sessionRecord ?? (await whatsappSessionRepository.findBySessionKey(this.sessionKey));

      const existingMetadata =
        existingRecord?.metadata &&
        typeof existingRecord.metadata === 'object' &&
        !Array.isArray(existingRecord.metadata)
          ? existingRecord.metadata
          : {};

      update.metadata = {
        ...existingMetadata,
        ...(partial.metadata && typeof partial.metadata === 'object' && !Array.isArray(partial.metadata)
          ? partial.metadata
          : {}),
      };
    }

    this.sessionRecord = await whatsappSessionRepository.upsertBySessionKey(
      this.sessionKey,
      update,
    );

    return this.sessionRecord;
  }

  getReconnectDelay() {
    const index = Math.min(this.reconnectAttempts, WHATSAPP_RECONNECT_DELAYS_MS.length - 1);
    return WHATSAPP_RECONNECT_DELAYS_MS[index];
  }

  clearReconnectTimer() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  async setStatus(status, extra = {}) {
    this.status = status;

    if (status === 'CONNECTING') {
      this.markConnecting();
    } else {
      this.clearConnecting();
    }

    if (status === 'READY') {
      this.reconnectExhausted = false;
      this.reconnectAttempts = 0;
      this.reconnectScheduledAt = null;
      this.lastError = null;
      this.noteHealthy();
    }

    await this.updateSessionState({
      status,
      ...extra,
    });

    eventBus.emitCrmEvent(CRM_EVENT_TYPES.WHATSAPP_STATUS, {
      status,
      sessionKey: this.sessionKey,
      sessionId: this.sessionId,
      displayName: this.displayName,
      phoneNumber: this.phoneNumber ?? extra.phoneNumber ?? null,
      lastError: this.lastError,
      isInitializing: this.isInitializing,
      reconnectInMs: this.reconnectScheduledAt
        ? Math.max(0, this.reconnectScheduledAt - Date.now())
        : null,
    });

    logger.info('WhatsApp status changed', { status, sessionKey: this.sessionKey });
  }

  handleIncomingMessage(message) {
    setImmediate(() => {
      const skipMedia = this.isMediaSyncing || this.isHistorySyncing;

      messageService
        .handleWhatsAppMessage(message, {
          whatsappSessionId: this.sessionId,
          skipMedia,
        })
        .catch((error) => {
          logger.error('Failed to process WhatsApp message', {
            error: error.message,
            stack: error.stack,
            from: message?.from,
            to: message?.to,
            fromMe: message?.fromMe,
          });
        });
    });
  }

  attachClientEvents(client) {
    client.on('qr', async (qr) => {
      try {
        this.qrCodeDataUrl = await QRCode.toDataURL(qr);
        await this.setStatus('QR_PENDING', { lastQrAt: new Date() });
        logger.info('WhatsApp QR code generated');
      } catch (error) {
        logger.error('Failed to generate WhatsApp QR code', { error: error.message });
      }
    });

    client.on('authenticated', async () => {
      this.qrCodeDataUrl = null;
      await this.setStatus('CONNECTING');
      logger.info('WhatsApp authenticated');
    });

    client.on('ready', async () => {
      this.reconnectAttempts = 0;
      this.reconnectExhausted = false;
      this.qrCodeDataUrl = null;
      this.lastError = null;
      this.waState = 'CONNECTED';

      const clientInfo = client.info;
      this.phoneNumber = clientInfo?.wid?.user ? `+${clientInfo.wid.user}` : null;
      const pushname = clientInfo?.pushname?.trim() || null;

      await this.setStatus('READY', {
        phoneNumber: this.phoneNumber,
        lastConnectedAt: new Date(),
        reconnectCount: 0,
        metadata: pushname ? { pushname } : undefined,
      });

      if (pushname) {
        const { businessNameBlocklistService } = await import('./businessNameBlocklistService.js');
        await businessNameBlocklistService.refresh().catch(() => {});
      }

      await activityService.log({
        type: ACTIVITY_TYPES.WHATSAPP_CONNECTED,
        description: `WhatsApp connected${this.phoneNumber ? `: ${this.phoneNumber}` : ''}`,
        metadata: {
          phoneNumber: this.phoneNumber,
          sessionKey: this.sessionKey,
        },
      });

      logger.info('WhatsApp client ready', { phoneNumber: this.phoneNumber });

      this.startKeepalive();

      if (env.WHATSAPP_HISTORY_ENABLED) {
        setTimeout(() => {
          if (this.isClientReady() && !this.isSessionBusy()) {
            this.startHistorySync();
          }
        }, env.WHATSAPP_HISTORY_START_DELAY_MS);
      }
    });

    client.on('auth_failure', async (message) => {
      this.lastError = `Authentication failed: ${message}`;
      logger.error('WhatsApp authentication failure', { message });
      await this.setStatus('DISCONNECTED', {
        metadata: { authFailure: message },
      });
      this.scheduleReconnect('auth_failure');
    });

    client.on('change_state', (state) => {
      this.waState = state;
      logger.info('WhatsApp socket state changed', { state, sessionKey: this.sessionKey });

      if (state === 'CONNECTED') {
        this.noteHealthy();
      }
    });

    client.on('disconnected', async (reason) => {
      this.waState = String(reason);
      this.clearKeepalive();
      this.status = 'DISCONNECTED';
      this.phoneNumber = null;
      this.qrCodeDataUrl = null;

      if (this.isHistorySyncing) {
        this.abortHistorySync(`disconnected:${reason}`);
      }

      if (isLogoutDisconnectReason(reason)) {
        this.lastError = 'WhatsApp logged out on the phone. Open Settings and scan the QR code again.';
        this.reconnectExhausted = true;

        await this.setStatus('DISCONNECTED', {
          metadata: { disconnectReason: reason, requiresQr: true },
        });

        logger.warn('WhatsApp logged out — QR scan required', { reason, sessionKey: this.sessionKey });
        return;
      }

      this.lastError = `Disconnected: ${reason}`;

      await this.setStatus('DISCONNECTED', {
        metadata: { disconnectReason: reason },
      });

      await activityService.log({
        type: ACTIVITY_TYPES.WHATSAPP_DISCONNECTED,
        description: `WhatsApp disconnected: ${reason}`,
        metadata: { reason },
      });

      logger.warn('WhatsApp disconnected', { reason, sessionKey: this.sessionKey });

      if (!this.isDestroying && shouldAttemptAutoReconnect(reason)) {
        this.scheduleReconnect('disconnected');
      }
    });

    client.on('message', (message) => {
      this.handleIncomingMessage(message);
    });

    client.on('message_create', (message) => {
      if (message.fromMe) {
        this.handleIncomingMessage(message);
      }
    });
  }

  buildClient() {
    return new Client({
      authStrategy: new LocalAuth({
        clientId: this.sessionKey,
        dataPath: path.resolve(env.WHATSAPP_SESSION_PATH),
      }),
      authTimeoutMs: READY_TIMEOUT_MS,
      takeoverOnConflict: true,
      takeoverTimeoutMs: 10000,
      webVersionCache: {
        type: 'local',
      },
      puppeteer: {
        headless: true,
        protocolTimeout: env.WHATSAPP_PROTOCOL_TIMEOUT_MS,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--disable-gpu',
          '--disable-background-timer-throttling',
          '--disable-backgrounding-occluded-windows',
          '--disable-renderer-backgrounding',
          '--disable-features=TranslateUI',
          '--disable-ipc-flooding-protection',
        ],
        handleSIGINT: false,
        handleSIGTERM: false,
      },
    });
  }

  getSessionDataDir() {
    return getSessionDataDir(env.WHATSAPP_SESSION_PATH, this.sessionKey);
  }

  isBrowserLockError(error) {
    return error?.message?.includes('browser is already running');
  }

  isRecoverableInitError(error) {
    const message = error?.message ?? '';

    return (
      this.isBrowserLockError(error) ||
      message.includes('Target closed') ||
      message.includes('Protocol error') ||
      message.includes('Session closed') ||
      message.includes('Execution context was destroyed') ||
      message.includes('Navigating frame was detached') ||
      message.includes('timed out') ||
      message.includes('did not become ready')
    );
  }

  async checkWhatsAppSocketState() {
    if (!this.client || typeof this.client.getState !== 'function') {
      return false;
    }

    try {
      const state = await withTimeout(this.client.getState(), 10000, 'WhatsApp getState');
      this.waState = state;
      return isUsableWhatsAppState(state);
    } catch {
      return false;
    }
  }

  isClientReady() {
    if (!this.client || this.status !== 'READY' || this.isDestroying) {
      return false;
    }

    // Match real WhatsApp Web: if the socket says CONNECTED, stay connected
    // even when the phone is offline or Puppeteer is briefly busy.
    if (isUsableWhatsAppState(this.waState)) {
      return true;
    }

    try {
      const browser = this.client.pupBrowser;
      const page = this.client.pupPage;

      if (!browser?.isConnected?.()) {
        return false;
      }

      if (page?.isClosed?.()) {
        return false;
      }

      return true;
    } catch {
      return false;
    }
  }

  handleUnhealthyClient(trigger = 'unhealthy_client') {
    if (this.isDestroying || this.isSessionBusy()) {
      return;
    }

    if (this.reconnectTimer) {
      return;
    }

    this.unhealthyRecoveryInFlight = true;
    this.clearKeepalive();

    logger.warn('WhatsApp client is unhealthy — scheduling reconnect', {
      trigger,
      sessionKey: this.sessionKey,
    });

    this.status = 'DISCONNECTED';
    this.phoneNumber = null;
    this.lastError = 'WhatsApp session lost. Reconnecting...';

    setImmediate(() => {
      this.destroyClient()
        .catch(() => {})
        .finally(() => {
          this.unhealthyRecoveryInFlight = false;

          if (!this.isDestroying) {
            this.scheduleReconnect(trigger);
          }
        });
    });
  }

  async trySoftReconnect() {
    if (!this.client?.pupPage || !this.client?.pupBrowser) {
      return false;
    }

    try {
      const browser = this.client.pupBrowser;
      const page = this.client.pupPage;

      if (!browser.isConnected() || page.isClosed()) {
        return false;
      }

      logger.info('Attempting WhatsApp soft reconnect', { sessionKey: this.sessionKey });

      await withTimeout(
        page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 }),
        50000,
        'WhatsApp soft reload',
      );

      if (this.status !== 'READY') {
        await withTimeout(
          this.waitForReady(this.client, 60000),
          65000,
          'WhatsApp soft reconnect ready',
        );
      }

      if (this.status === 'READY' && this.isClientReady()) {
        this.noteHealthy();
        this.startKeepalive();
        return true;
      }
    } catch (error) {
      logger.warn('WhatsApp soft reconnect failed', {
        sessionKey: this.sessionKey,
        error: error.message,
      });
    }

    return false;
  }

  async destroyClient() {
    if (!this.client) {
      return;
    }

    const client = this.client;
    this.client = null;

    try {
      const browser = client.pupBrowser;

      if (browser?.isConnected?.()) {
        await browser.close();
      }

      await client.destroy();
    } catch (error) {
      logger.warn('Error while destroying WhatsApp client', { error: error.message });
    } finally {
      clearStaleBrowserLocks(this.getSessionDataDir());
    }
  }

  withTimeout(promise, timeoutMs, label) {
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  }

  scheduleReconnect(trigger) {
    if (this.isDestroying || this.isInitializing || this.reconnectExhausted) {
      return;
    }

    if (this.reconnectAttempts >= env.WHATSAPP_RECONNECT_MAX_ATTEMPTS) {
      this.reconnectExhausted = true;
      this.lastError = 'Maximum reconnect attempts reached. Use Reconnect in Settings.';
      logger.error('WhatsApp reconnect attempts exhausted', {
        attempts: this.reconnectAttempts,
        trigger,
      });
      return;
    }

    this.clearReconnectTimer();

    const delayMs = trigger === 'health_check_idle' ? 1000 : this.getReconnectDelay();
    this.reconnectScheduledAt = Date.now() + delayMs;

    logger.info('Scheduling WhatsApp reconnect', {
      trigger,
      delayMs,
      attempt: this.reconnectAttempts + 1,
    });

    this.reconnectTimer = setTimeout(() => {
      this.reconnectScheduledAt = null;
      this.reconnect(trigger).catch((error) => {
        logger.error('WhatsApp reconnect failed', {
          error: error.message,
          stack: error.stack,
        });
      });
    }, delayMs);

    this.reconnectTimer.unref();
  }

  async reconnect(trigger = 'manual') {
    if (this.isInitializing) {
      logger.warn('WhatsApp reconnect skipped because initialization is in progress');
      return;
    }

    if (this.isHistorySyncing) {
      this.abortHistorySync(`reconnect:${trigger}`);
    }

    this.isMediaSyncing = false;
    this.clearReconnectTimer();
    this.reconnectAttempts += 1;
    this.reconnectExhausted = false;

    await this.updateSessionState({
      reconnectCount: this.reconnectAttempts,
      metadata: { lastReconnectTrigger: trigger },
    });

    if (shouldTrySoftReconnect(trigger)) {
      const softOk = await this.trySoftReconnect();

      if (softOk) {
        this.reconnectAttempts = 0;
        this.lastError = null;
        logger.info('WhatsApp soft reconnect succeeded — skipped full restart', {
          sessionKey: this.sessionKey,
          trigger,
        });
        return;
      }
    }

    await this.destroyClient();

    if (shouldUseFullBrowserRecovery(trigger) || this.isBrowserLockError({ message: trigger })) {
      await recoverBrowserSession(this.getSessionDataDir());
    } else {
      await recoverBrowserSession(this.getSessionDataDir(), { quick: true });
    }

    await this.initialize();
  }

  async forceReconnect() {
    this.reconnectAttempts = 0;
    this.reconnectExhausted = false;
    this.lastError = null;
    this.healthFailureStrikes = 0;
    this.clearReconnectTimer();
    this.clearConnecting();
    this.clearKeepalive();

    if (this.isHistorySyncing) {
      this.abortHistorySync('manual_reconnect');
    }

    await this.destroyClient();
    await recoverBrowserSession(this.getSessionDataDir());
    await this.initialize();
  }

  async initialize(allowRecoveryRetry = true) {
    return whatsappService.withSessionInitLock(this.sessionKey, () =>
      this.initializeInternal(allowRecoveryRetry),
    );
  }

  async initializeInternal(allowRecoveryRetry = true) {
    if (this.isInitializing) {
      logger.warn('WhatsApp initialize skipped — already in progress');
      return;
    }

    if (this.isDestroying) {
      logger.warn('WhatsApp initialize skipped — service is shutting down');
      return;
    }

    this.isInitializing = true;

    try {
      await this.ensureDirectories();
      await this.ensureSessionRecord();
      await this.destroyClient();
      clearStaleBrowserLocks(this.getSessionDataDir());
      await this.setStatus('CONNECTING');

      const client = this.buildClient();
      this.attachClientEvents(client);
      this.client = client;

      await this.withTimeout(client.initialize(), INIT_TIMEOUT_MS, 'WhatsApp initialization');

      if (this.status === 'QR_PENDING') {
        return;
      }

      if (this.status !== 'READY') {
        await this.withTimeout(
          this.waitForReady(client, READY_TIMEOUT_MS),
          READY_TIMEOUT_MS + 5000,
          'WhatsApp ready after auth',
        );
      }
    } catch (error) {
      if (allowRecoveryRetry && this.isRecoverableInitError(error)) {
        logger.warn('Recoverable WhatsApp init error — cleaning session and retrying', {
          sessionDir: this.getSessionDataDir(),
          error: error.message,
        });

        this.client = null;
        this.isInitializing = false;
        await recoverBrowserSession(this.getSessionDataDir());

        return whatsappService.withSessionInitLock(this.sessionKey, () =>
          this.initializeInternal(false),
        );
      }

      this.client = null;
      this.lastError = error.message;

      await this.setStatus('DISCONNECTED', {
        metadata: { initializeError: error.message },
      });

      logger.error('WhatsApp initialization failed', {
        error: error.message,
        stack: error.stack,
      });

      if (!this.isDestroying) {
        this.scheduleReconnect('initialize_failure');
      }

      throw error;
    } finally {
      this.isInitializing = false;
    }
  }

  async hasCompletedHistorySync() {
    if (this.historySyncStatus === 'completed') {
      return true;
    }

    const session = await whatsappSessionRepository.findBySessionKey(this.sessionKey);

    if (session) {
      this.sessionRecord = session;
    }

    return session?.metadata?.historySync?.status === 'completed';
  }

  getHistoryResumeIndex(force = false) {
    if (force || this.historySyncStatus === 'completed') {
      return 0;
    }

    const historySync = this.sessionRecord?.metadata?.historySync;

    if (historySync?.status === 'partial' || historySync?.status === 'interrupted') {
      return Number(historySync.lastChatIndex ?? 0);
    }

    return 0;
  }

  touchHistoryProgress(progress) {
    this.historySyncProgress = progress;
    this.historySyncLastProgressAt = Date.now();
    eventBus.emitCrmEvent(CRM_EVENT_TYPES.WHATSAPP_STATUS, {
      sessionKey: this.sessionKey,
      historySyncProgress: progress,
      isHistorySyncing: true,
    });
  }

  clearHistoryWatchdog() {
    if (this.historySyncWatchdog) {
      clearInterval(this.historySyncWatchdog);
      this.historySyncWatchdog = null;
    }
  }

  startHistoryWatchdog() {
    this.clearHistoryWatchdog();
    this.historySyncLastProgressAt = Date.now();

    this.historySyncWatchdog = setInterval(() => {
      if (!this.isHistorySyncing || !this.historySyncLastProgressAt) {
        return;
      }

      const stalledForMs = Date.now() - this.historySyncLastProgressAt;

      if (stalledForMs >= env.WHATSAPP_HISTORY_STALL_MS) {
        logger.warn('WhatsApp history sync stalled — aborting', {
          sessionKey: this.sessionKey,
          stalledForMs,
          progress: this.historySyncProgress,
        });
        this.abortHistorySync('history_sync_stalled');
      }
    }, 30000);

    this.historySyncWatchdog.unref();
  }

  abortHistorySync(reason = 'history_sync_aborted') {
    if (this.historySyncAbortController) {
      this.historySyncAbortController.abort(reason);
    }
  }

  async saveHistoryCheckpoint(progress, status = 'partial') {
    const payload = {
      status,
      lastChatIndex: progress.chatsProcessed ?? 0,
      chatsTotal: progress.chatsTotal ?? 0,
      stats: progress,
      updatedAt: new Date().toISOString(),
    };

    await this.updateSessionState({
      metadata: {
        historySync: payload,
      },
    });

    this.historySyncStatus = status;
  }

  scheduleMissingMediaSync(delayMs = 60000) {
    setTimeout(() => {
      if (this.isDestroying) {
        return;
      }

      if (
        !this.isClientReady() ||
        this.isMediaSyncing ||
        this.isInitializing ||
        this.isHistorySyncing ||
        this.status !== 'READY'
      ) {
        this.scheduleMissingMediaSync(30000);
        return;
      }

      messageRepository
        .countMissingMedia({ whatsappSessionId: this.sessionId })
        .then((missing) => {
          if (missing <= 0) {
            return;
          }

          logger.info('Starting background media download', {
            sessionKey: this.sessionKey,
            missing,
          });

          return this.syncMissingMedia();
        })
        .catch((error) => {
          logger.warn('Background media sync failed', {
            sessionKey: this.sessionKey,
            error: error.message,
          });
        });
    }, delayMs);
  }

  startHistorySync() {
    if (this.isHistorySyncing || !this.isClientReady()) {
      return;
    }

    this.hasCompletedHistorySync()
      .then((completed) => {
        if (completed) {
          logger.info('WhatsApp history sync skipped — already completed', {
            sessionKey: this.sessionKey,
          });
          this.scheduleMissingMediaSync();
          return;
        }

        whatsappService
          .enqueueHistorySync(this.sessionKey, () => this.runHistorySync(false))
          .catch((error) => {
            logger.error('Background history sync failed', {
              sessionKey: this.sessionKey,
              error: error.message,
            });
          });
      })
      .catch((error) => {
        logger.warn('Could not check history sync status', { error: error.message });
      });
  }

  async runHistorySync(force = false) {
    if (!this.isClientReady()) {
      throw new Error('WhatsApp is not connected');
    }

    if (!force && (await this.hasCompletedHistorySync())) {
      this.historySyncStatus = 'completed';
      this.scheduleMissingMediaSync();
      return this.historySyncResult ?? { status: 'already_completed' };
    }

    if (this.isHistorySyncing) {
      return this.historySyncProgress ?? { status: 'running' };
    }

    if (!this.sessionRecord) {
      await this.ensureSessionRecord();
    }

    const startIndex = force ? 0 : this.getHistoryResumeIndex(force);

    this.isHistorySyncing = true;
    this.historySyncStatus = 'running';
    this.historySyncProgress = {
      chatsProcessed: startIndex,
      chatsTotal: this.sessionRecord?.metadata?.historySync?.chatsTotal ?? 0,
      messagesImported: 0,
      resumedFromIndex: startIndex,
    };
    this.historySyncResult = null;
    this.historySyncAbortController = new AbortController();
    this.startHistoryWatchdog();

    await this.saveHistoryCheckpoint(this.historySyncProgress, 'running');

    try {
      const stats = await whatsappHistoryService.syncAllChats(
        this.client,
        (progress) => {
          this.touchHistoryProgress(progress);
        },
        {
          whatsappSessionId: this.sessionId,
          signal: this.historySyncAbortController.signal,
          startIndex,
          onCheckpoint: async (progress) => {
            await this.saveHistoryCheckpoint(progress, 'partial');
          },
        },
      );

      this.historySyncStatus = 'completed';
      this.historySyncResult = stats;

      await this.updateSessionState({
        metadata: {
          historySync: {
            status: 'completed',
            completedAt: new Date().toISOString(),
            lastChatIndex: stats.chatsProcessed,
            chatsTotal: stats.chatsTotal,
            stats,
          },
        },
      });

      this.scheduleMissingMediaSync();

      return stats;
    } catch (error) {
      const isAbort = error?.message?.includes('aborted') || error?.message?.includes('stall');

      if (this.isRecoverableInitError(error)) {
        this.historySyncStatus = 'interrupted';
        this.lastError = 'WhatsApp session lost during history sync. Reconnecting...';

        if (this.historySyncProgress) {
          await this.saveHistoryCheckpoint(this.historySyncProgress, 'interrupted');
        }

        this.scheduleReconnect('history_sync');
        return this.historySyncProgress ?? { status: 'interrupted' };
      }

      if (isAbort && this.historySyncProgress) {
        this.historySyncStatus = 'partial';
        this.lastError = `History import paused at ${this.historySyncProgress.chatsProcessed}/${this.historySyncProgress.chatsTotal} chats. Click Import to resume.`;
        await this.saveHistoryCheckpoint(this.historySyncProgress, 'partial');
        return this.historySyncProgress;
      }

      this.historySyncStatus = 'failed';
      this.lastError = `History sync failed: ${error.message}`;

      await this.updateSessionState({
        metadata: {
          historySync: {
            status: 'failed',
            failedAt: new Date().toISOString(),
            error: error.message,
            lastChatIndex: this.historySyncProgress?.chatsProcessed ?? startIndex,
            chatsTotal: this.historySyncProgress?.chatsTotal ?? 0,
          },
        },
      });

      throw error;
    } finally {
      this.historySyncAbortController = null;
      this.clearHistoryWatchdog();
      this.isHistorySyncing = false;
    }
  }

  async syncChatHistory(force = false) {
    return whatsappService.enqueueHistorySync(this.sessionKey, () => this.runHistorySync(force));
  }

  async syncMissingMedia() {
    if (!this.isClientReady()) {
      throw new Error('WhatsApp is not connected');
    }

    if (this.isMediaSyncing) {
      return { status: 'running' };
    }

    this.isMediaSyncing = true;

    try {
      return await messageService.syncMissingMediaForSession(
        this.client,
        this.sessionId,
        null,
        () => this.isClientReady() && !this.isDestroying && !this.isInitializing,
      );
    } finally {
      this.isMediaSyncing = false;
    }
  }

  async getStatus() {
    const session = await whatsappSessionRepository.findBySessionKey(this.sessionKey);
    const dbStatus = session?.status ?? 'DISCONNECTED';

    if (
      this.status === 'DISCONNECTED' &&
      dbStatus === 'CONNECTING' &&
      !this.isInitializing &&
      !this.client
    ) {
      this.scheduleReconnect('stale_db_connecting');
    }

    let effectiveStatus = this.status;

    if (this.status === 'DISCONNECTED' && dbStatus === 'READY' && !this.client && this.isInitializing) {
      effectiveStatus = 'CONNECTING';
    }

    if (effectiveStatus === 'READY' && !this.isClientReady()) {
      effectiveStatus = 'CONNECTING';
    }

    if (
      effectiveStatus === 'CONNECTING' &&
      !this.isInitializing &&
      !this.client &&
      this.connectingSince &&
      Date.now() - this.connectingSince > WHATSAPP_CONNECTING_STALE_MS
    ) {
      effectiveStatus = 'DISCONNECTED';
    }

    const reconnectInMs = this.reconnectScheduledAt
      ? Math.max(0, this.reconnectScheduledAt - Date.now())
      : null;

    const missingMediaCount = await messageRepository.countMissingMedia({
      whatsappSessionId: this.sessionId,
    });

    return {
      status: effectiveStatus,
      phoneNumber: this.phoneNumber ?? session?.phoneNumber ?? null,
      lastConnectedAt: session?.lastConnectedAt ?? null,
      lastQrAt: session?.lastQrAt ?? null,
      reconnectCount: session?.reconnectCount ?? 0,
      reconnectAttempts: this.reconnectAttempts,
      reconnectExhausted: this.reconnectExhausted,
      isInitializing: this.isInitializing,
      isReconnecting: Boolean(this.reconnectTimer),
      reconnectInMs,
      connectingForMs: this.connectingSince ? Date.now() - this.connectingSince : null,
      lastError: this.lastError,
      hasQr: Boolean(this.qrCodeDataUrl),
      sessionKey: this.sessionKey,
      sessionId: this.sessionId,
      displayName: this.displayName ?? session?.displayName ?? this.sessionKey,
      historySyncStatus: this.historySyncStatus,
      historySyncProgress: this.historySyncProgress,
      historySyncResult: this.historySyncResult,
      isHistorySyncing: this.isHistorySyncing,
      isMediaSyncing: this.isMediaSyncing,
      missingMediaCount,
    };
  }

  async getQrCode() {
    if (this.status !== 'QR_PENDING' || !this.qrCodeDataUrl) {
      return null;
    }

    return {
      qr: this.qrCodeDataUrl,
      status: this.status,
      generatedAt: new Date().toISOString(),
    };
  }

  enforceSendRateLimit() {
    const now = Date.now();
    this.lastSendTimes = this.lastSendTimes.filter((time) => now - time < 60000);

    if (this.lastSendTimes.length >= env.WHATSAPP_MAX_OUTBOUND_PER_MINUTE) {
      throw new AppError(
        'WhatsApp send rate limit exceeded. Try again in a minute.',
        429,
        ERROR_CODES.RATE_LIMITED,
      );
    }
  }

  async sendTextMessage(phone, text) {
    let ready = this.isClientReady();

    if (!ready) {
      ready = await this.checkWhatsAppSocketState();
    }

    if (!ready) {
      if (!this.isInitializing && !this.isDestroying && !this.isSessionBusy()) {
        this.healthFailureStrikes += 1;

        if (this.healthFailureStrikes >= env.WHATSAPP_HEALTH_FAILURE_STRIKES) {
          this.handleUnhealthyClient('send_attempt');
        }
      }

      throw new AppError(
        'WhatsApp is not connected. Open Settings and wait for Connected status, or click Reconnect.',
        503,
        ERROR_CODES.SERVICE_UNAVAILABLE,
      );
    }

    const trimmed = text?.trim();

    if (!trimmed) {
      throw new AppError('Message body is required', 400, ERROR_CODES.VALIDATION_ERROR);
    }

    this.enforceSendRateLimit();

    const digits = String(phone).replace(/\D/g, '');

    if (!digits) {
      throw new AppError('Invalid phone number', 400, ERROR_CODES.VALIDATION_ERROR);
    }

    if (env.WHATSAPP_SEND_DELAY_MS > 0) {
      await new Promise((resolve) => {
        setTimeout(resolve, env.WHATSAPP_SEND_DELAY_MS);
      });
    }

    const chatId = `${digits}@c.us`;

    try {
      const sentMessage = await this.client.sendMessage(chatId, trimmed);
      this.lastSendTimes.push(Date.now());
      return sentMessage;
    } catch (error) {
      if (this.isRecoverableInitError(error)) {
        this.handleUnhealthyClient('send_failed');
        throw new AppError(
          'WhatsApp session was lost while sending. Reconnecting — try again in a moment.',
          503,
          ERROR_CODES.SERVICE_UNAVAILABLE,
        );
      }

      throw error;
    }
  }

  async destroy() {
    this.isDestroying = true;
    this.clearReconnectTimer();
    this.clearKeepalive();
    this.reconnectScheduledAt = null;
    this.clearConnecting();
    await this.destroyClient();
    await this.setStatus('DISCONNECTED');
    logger.info('WhatsApp session client destroyed', { sessionKey: this.sessionKey });
  }

  resetHistorySyncState() {
    this.abortHistorySync('history_reset');
    this.clearHistoryWatchdog();
    this.isHistorySyncing = false;
    this.historySyncStatus = 'idle';
    this.historySyncProgress = null;
    this.historySyncResult = null;
    this.historySyncAbortController = null;
  }
}

class WhatsAppManager {
  constructor() {
    this.clients = new Map();
    this.sessionMonitorTimer = null;
    this.historySyncChain = Promise.resolve();
    this.sessionInitChain = Promise.resolve();
  }

  withSessionInitLock(_sessionKey, task) {
    const run = this.sessionInitChain.then(() => task());

    this.sessionInitChain = run.catch((error) => {
      logger.warn('WhatsApp session init lock task failed', { error: error.message });
    });

    return run;
  }

  enqueueHistorySync(sessionKey, task) {
    const run = this.historySyncChain.then(async () => {
      logger.info('WhatsApp history sync queued', { sessionKey });
      return task();
    });

    this.historySyncChain = run.catch((error) => {
      logger.warn('WhatsApp history sync queue task failed', {
        sessionKey,
        error: error.message,
      });
    });

    return run;
  }

  async normalizeStaleHistorySync(record) {
    const historySync = record.metadata?.historySync;

    if (historySync?.status !== 'running') {
      return record;
    }

    const updated = await whatsappSessionRepository.upsertBySessionKey(record.sessionKey, {
      metadata: {
        historySync: {
          ...historySync,
          status: 'partial',
          updatedAt: new Date().toISOString(),
        },
      },
    });

    logger.warn('Recovered stale WhatsApp history sync state', {
      sessionKey: record.sessionKey,
      lastChatIndex: historySync.lastChatIndex ?? historySync.stats?.chatsProcessed ?? 0,
    });

    return updated;
  }

  getClient(sessionKey) {
    return this.clients.get(sessionKey) ?? null;
  }

  getClientBySessionId(sessionId) {
    for (const client of this.clients.values()) {
      if (client.sessionId === sessionId) {
        return client;
      }
    }

    return null;
  }

  listClients() {
    return [...this.clients.values()];
  }

  async registerSessionRecord(record) {
    const normalizedRecord = await this.normalizeStaleHistorySync(record);

    let client = this.clients.get(normalizedRecord.sessionKey);

    if (!client) {
      client = new WhatsAppSessionClient({
        sessionKey: normalizedRecord.sessionKey,
        sessionId: normalizedRecord.id,
        displayName: normalizedRecord.displayName,
      });
      this.clients.set(normalizedRecord.sessionKey, client);
    } else {
      client.setSessionRecord(normalizedRecord);
    }

    return client;
  }

  slugifySessionKey(name) {
    const base =
      String(name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'account';

    return base;
  }

  async createUniqueSessionKey(displayName) {
    const base = this.slugifySessionKey(displayName);
    let candidate = base;
    let suffix = 1;

    while (await whatsappSessionRepository.findBySessionKey(candidate)) {
      suffix += 1;
      candidate = `${base}-${suffix}`;
    }

    return candidate;
  }

  async createSession({ displayName }) {
    const trimmedName = displayName?.trim();

    if (!trimmedName) {
      throw new AppError('Account name is required', 400, ERROR_CODES.VALIDATION_ERROR);
    }

    const sessionKey = await this.createUniqueSessionKey(trimmedName);
    const record = await whatsappSessionRepository.create({
      sessionKey,
      displayName: trimmedName,
      status: 'DISCONNECTED',
      isActive: true,
    });

    const client = await this.registerSessionRecord(record);
    client.initialize().catch((error) => {
      logger.warn('WhatsApp session init failed after create', {
        sessionKey,
        error: error.message,
      });
    });

    return record;
  }

  async initializeAll() {
    const sessions = await whatsappSessionRepository.findAllActive();
    this.startSessionMonitor();

    for (const record of sessions) {
      const client = await this.registerSessionRecord(record);

      try {
        await client.initialize();
      } catch (error) {
        logger.warn('WhatsApp session failed on startup — will retry automatically', {
          sessionKey: record.sessionKey,
          error: error.message,
        });
      }

      if (env.WHATSAPP_SESSION_START_DELAY_MS > 0) {
        await new Promise((resolve) => {
          setTimeout(resolve, env.WHATSAPP_SESSION_START_DELAY_MS);
        });
      }
    }
  }

  startSessionMonitor() {
    if (this.sessionMonitorTimer) {
      return;
    }

    this.sessionMonitorTimer = setInterval(() => {
      this.runSessionHealthChecks().catch((error) => {
        logger.warn('WhatsApp manager health check failed', { error: error.message });
      });
    }, WHATSAPP_SESSION_MONITOR_MS);

    this.sessionMonitorTimer.unref();
    logger.info('WhatsApp session monitor started', { intervalMs: WHATSAPP_SESSION_MONITOR_MS });
  }

  stopSessionMonitor() {
    if (this.sessionMonitorTimer) {
      clearInterval(this.sessionMonitorTimer);
      this.sessionMonitorTimer = null;
    }
  }

  async runSessionHealthChecks() {
    for (const client of this.clients.values()) {
      await client.runSessionHealthCheck();
    }
  }

  async listSessions() {
    const records = await whatsappSessionRepository.findAllActive();
    const statuses = await Promise.all(
      records.map(async (record) => {
        const client = this.clients.get(record.sessionKey);
        return client ? client.getStatus() : this.buildDbOnlyStatus(record);
      }),
    );

    return statuses;
  }

  buildDbOnlyStatus(record) {
    const historySync = record.metadata?.historySync;

    return {
      status: record.status,
      phoneNumber: record.phoneNumber,
      lastConnectedAt: record.lastConnectedAt,
      lastQrAt: record.lastQrAt,
      reconnectCount: record.reconnectCount,
      reconnectAttempts: 0,
      reconnectExhausted: false,
      isInitializing: false,
      isReconnecting: false,
      reconnectInMs: null,
      connectingForMs: null,
      lastError:
        historySync?.status === 'partial'
          ? 'History import paused — click Import to resume.'
          : null,
      hasQr: false,
      sessionKey: record.sessionKey,
      sessionId: record.id,
      displayName: record.displayName ?? record.sessionKey,
      historySyncStatus: historySync?.status ?? 'idle',
      historySyncProgress: historySync?.stats
        ? {
            chatsProcessed: historySync.lastChatIndex ?? historySync.stats.chatsProcessed ?? 0,
            chatsTotal: historySync.chatsTotal ?? historySync.stats.chatsTotal ?? 0,
            messagesImported: historySync.stats.messagesImported ?? 0,
          }
        : null,
      historySyncResult: historySync?.stats ?? null,
      isHistorySyncing: false,
    };
  }

  async getSessionStatus(sessionKey) {
    const client = this.clients.get(sessionKey);

    if (client) {
      return client.getStatus();
    }

    const record = await whatsappSessionRepository.findBySessionKey(sessionKey);

    if (!record) {
      throw new AppError('WhatsApp account not found', 404, ERROR_CODES.NOT_FOUND);
    }

    return this.buildDbOnlyStatus(record);
  }

  async getQrCode(sessionKey) {
    const client = this.clients.get(sessionKey);

    if (!client) {
      throw new AppError('WhatsApp account is not loaded', 404, ERROR_CODES.NOT_FOUND);
    }

    const qr = await client.getQrCode();

    return qr ? { ...qr, sessionKey, sessionId: client.sessionId } : null;
  }

  async forceReconnect(sessionKey) {
    const client = await this.ensureLoadedClient(sessionKey);
    await client.forceReconnect();
    return client.getStatus();
  }

  async syncChatHistory(sessionKey, { force = false } = {}) {
    const client = await this.ensureLoadedClient(sessionKey);
    client.syncChatHistory(force).catch((error) => {
      logger.error('Manual history sync failed', {
        sessionKey,
        error: error.message,
      });
    });

    return client.getStatus();
  }

  async syncMissingMedia(sessionKey) {
    const client = await this.ensureLoadedClient(sessionKey);
    client.syncMissingMedia().catch((error) => {
      logger.error('Manual media sync failed', {
        sessionKey,
        error: error.message,
      });
    });

    return client.getStatus();
  }

  async syncAllMissingMedia() {
    const pending = await messageRepository.countMissingMedia({});
    const sessions = [];

    for (const client of this.listClients()) {
      if (!client.isClientReady()) {
        sessions.push({
          sessionKey: client.sessionKey,
          status: 'not_connected',
        });
        continue;
      }

      client.syncMissingMedia().catch((error) => {
        logger.error('Bulk media sync failed', {
          sessionKey: client.sessionKey,
          error: error.message,
        });
      });

      sessions.push({
        sessionKey: client.sessionKey,
        status: 'started',
      });
    }

    return { pending, sessions };
  }

  async clearAllMessagesAndReimport() {
    const deleted = await messageRepository.deleteAll();
    await leadRepository.clearLastMessageAtForAll();
    await whatsappSessionRepository.resetHistorySyncForAll();

    const importTargets = [];

    for (const client of this.listClients()) {
      client.resetHistorySyncState();

      const session = await whatsappSessionRepository.findBySessionKey(client.sessionKey);

      if (session) {
        client.setSessionRecord(session);
      }

      if (client.isClientReady()) {
        importTargets.push(client.sessionKey);
        client.syncChatHistory(true).catch((error) => {
          logger.error('Re-import after clear failed', {
            sessionKey: client.sessionKey,
            error: error.message,
          });
        });
      }
    }

    logger.info('All messages cleared — history re-import started', {
      messagesDeleted: deleted.count,
      importTargets,
    });

    return {
      messagesDeleted: deleted.count,
      importStartedFor: importTargets,
    };
  }

  async ensureLoadedClient(sessionKey) {
    let client = this.clients.get(sessionKey);

    if (client) {
      return client;
    }

    const record = await whatsappSessionRepository.findBySessionKey(sessionKey);

    if (!record) {
      throw new AppError('WhatsApp account not found', 404, ERROR_CODES.NOT_FOUND);
    }

    client = await this.registerSessionRecord(record);
    return client;
  }

  getFirstReadyClient() {
    for (const client of this.clients.values()) {
      if (client.isClientReady()) {
        return client;
      }
    }

    return null;
  }

  resolveClientForSend(sessionId) {
    if (sessionId) {
      const client = this.getClientBySessionId(sessionId);

      if (!client) {
        throw new AppError('Selected WhatsApp account is not available', 503, ERROR_CODES.SERVICE_UNAVAILABLE);
      }

      return client;
    }

    const readyClient = this.getFirstReadyClient();

    if (!readyClient) {
      throw new AppError(
        'No WhatsApp account is connected. Open Settings and connect an account.',
        503,
        ERROR_CODES.SERVICE_UNAVAILABLE,
      );
    }

    return readyClient;
  }

  async sendTextMessage(phone, text, sessionId = null) {
    const client = this.resolveClientForSend(sessionId);
    const sentMessage = await client.sendTextMessage(phone, text);
    sentMessage.__crmSessionId = client.sessionId;
    sentMessage.__crmSessionKey = client.sessionKey;
    return sentMessage;
  }

  async destroy() {
    this.stopSessionMonitor();

    await Promise.all(
      [...this.clients.values()].map((client) =>
        client.destroy().catch((error) => {
          logger.warn('Failed to destroy WhatsApp client', {
            sessionKey: client.sessionKey,
            error: error.message,
          });
        }),
      ),
    );

    this.clients.clear();
    logger.info('WhatsApp manager destroyed');
  }
}

export const whatsappService = new WhatsAppManager();
