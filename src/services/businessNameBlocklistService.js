import { env } from '../config/env.js';
import { whatsappSessionRepository } from '../repositories/whatsappSessionRepository.js';
import { settingsService } from '../services/settingsService.js';

const normalizeBlockKey = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

let blocklist = new Set();

export const businessNameBlocklistService = {
  getBlocklist() {
    return [...blocklist];
  },

  isBusinessOwnedName(name) {
    if (!name || typeof name !== 'string') {
      return false;
    }

    const key = normalizeBlockKey(name);
    return key.length > 0 && blocklist.has(key);
  },

  async refresh() {
    const [sessions, businessSettings] = await Promise.all([
      whatsappSessionRepository.findAllActive(),
      settingsService.getBusinessSettings().catch(() => ({ companyName: env.COMPANY_NAME })),
    ]);

    const names = new Set();

    const add = (value) => {
      const key = normalizeBlockKey(value);

      if (key) {
        names.add(key);
      }
    };

    add(env.COMPANY_NAME);
    add(businessSettings?.companyName);

    for (const session of sessions) {
      add(session.displayName);
      add(session.sessionKey);
      add(session.phoneNumber);

      const metadata = session.metadata;

      if (metadata && typeof metadata === 'object') {
        add(metadata.pushname);
        add(metadata.profileName);
        add(metadata.businessName);
      }
    }

    ['synet formation2', 'synet academy', 'synet formation'].forEach(add);

    blocklist = names;
    return this.getBlocklist();
  },
};

export const isBusinessOwnedName = (name) => businessNameBlocklistService.isBusinessOwnedName(name);
