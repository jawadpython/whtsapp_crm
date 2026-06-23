import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { logger } from './logger.js';

const execAsync = promisify(exec);

const LOCK_FILES = [
  'lockfile',
  'DevToolsActivePort',
  'SingletonLock',
  'SingletonCookie',
  'SingletonSocket',
];

export const getSessionDataDir = (sessionPath, sessionKey) =>
  path.join(path.resolve(sessionPath), `session-${sessionKey}`);

export const clearStaleBrowserLocks = (sessionDataDir) => {
  let removed = 0;

  for (const file of LOCK_FILES) {
    const filePath = path.join(sessionDataDir, file);

    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        removed += 1;
        logger.info('Removed stale browser lock file', { file });
      }
    } catch (error) {
      logger.warn('Failed to remove browser lock file', { file, error: error.message });
    }
  }

  return removed;
};

export const killOrphanedSessionBrowsers = async (sessionDataDir) => {
  const sessionFolder = path.basename(sessionDataDir);

  if (process.platform === 'win32') {
    const command = `powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"name='chrome.exe'\\" | Where-Object { $_.CommandLine -like '*${sessionFolder}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"`;

    try {
      await execAsync(command, { timeout: 10000 });
      logger.info('Checked for orphaned Chrome processes', { sessionFolder });
    } catch (error) {
      logger.warn('Could not clean orphaned Chrome processes', { error: error.message });
    }

    return;
  }

  try {
    await execAsync(`pkill -f "${sessionFolder}" || true`, { timeout: 5000 });
  } catch {
    // Non-fatal on Linux/macOS
  }
};

const delay = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export const recoverBrowserSession = async (sessionDataDir, { quick = false } = {}) => {
  if (!quick) {
    await killOrphanedSessionBrowsers(sessionDataDir);
    await delay(1000);
  }

  clearStaleBrowserLocks(sessionDataDir);
  await delay(quick ? 200 : 500);
};
