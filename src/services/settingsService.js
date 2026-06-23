import { settingsRepository } from '../repositories/settingsRepository.js';
import { DEFAULT_APP_SETTINGS } from '../utils/constants.js';
import { env } from '../config/env.js';

const SETTINGS_KEYS = {
  BUSINESS: 'business',
  AUTOMATION: 'automation',
};

export const settingsService = {
  async getBusinessSettings() {
    const stored = await settingsRepository.findByKey(SETTINGS_KEYS.BUSINESS);

    return {
      ...DEFAULT_APP_SETTINGS.business,
      companyName: env.COMPANY_NAME,
      timezone: env.BUSINESS_TIMEZONE,
      ...(stored?.value ?? {}),
    };
  },

  async getAutomationSettings() {
    const stored = await settingsRepository.findByKey(SETTINGS_KEYS.AUTOMATION);
    return {
      ...DEFAULT_APP_SETTINGS.automation,
      ...(stored?.value ?? {}),
    };
  },

  async getAll() {
    const [business, automation] = await Promise.all([
      this.getBusinessSettings(),
      this.getAutomationSettings(),
    ]);

    return { business, automation };
  },

  async updateBusiness(value) {
    const current = await this.getBusinessSettings();
    const merged = { ...current, ...value };
    await settingsRepository.upsert(SETTINGS_KEYS.BUSINESS, merged);
    return merged;
  },

  async updateAutomation(value) {
    const current = await this.getAutomationSettings();
    const merged = { ...current, ...value };
    await settingsRepository.upsert(SETTINGS_KEYS.AUTOMATION, merged);
    return merged;
  },

  isWithinBusinessHours(businessSettings = null) {
    const settings = businessSettings ?? DEFAULT_APP_SETTINGS.business;
    const now = new Date();
    const day = now.getDay();
    const days = settings.days ?? [1, 2, 3, 4, 5];

    if (!days.includes(day)) {
      return false;
    }

    const [startH, startM] = (settings.hoursStart ?? '09:00').split(':').map(Number);
    const [endH, endM] = (settings.hoursEnd ?? '18:00').split(':').map(Number);
    const minutes = now.getHours() * 60 + now.getMinutes();
    const startMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;

    return minutes >= startMinutes && minutes < endMinutes;
  },
};
