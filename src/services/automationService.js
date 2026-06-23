import { automationRepository } from '../repositories/automationRepository.js';
import { labelService } from './labelService.js';
import { taskService } from './taskService.js';
import { leadService } from './leadService.js';
import { settingsService } from './settingsService.js';
import { whatsappService } from './whatsappService.js';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/constants.js';
import { renderTemplate } from '../utils/templateRenderer.js';

export const automationService = {
  async list({ activeOnly = false } = {}) {
    return automationRepository.findAll({ activeOnly });
  },

  async getById(id) {
    const rule = await automationRepository.findById(id);

    if (!rule) {
      throw new AppError('Automation rule not found', 404, ERROR_CODES.NOT_FOUND);
    }

    return rule;
  },

  async create(data) {
    return automationRepository.create({
      name: data.name.trim(),
      trigger: data.trigger,
      triggerData: data.triggerData ?? null,
      action: data.action,
      actionData: data.actionData ?? null,
      isActive: data.isActive ?? true,
    });
  },

  async update(id, data) {
    await this.getById(id);

    const updateData = {};

    if (data.name !== undefined) updateData.name = data.name.trim();
    if (data.trigger !== undefined) updateData.trigger = data.trigger;
    if (data.triggerData !== undefined) updateData.triggerData = data.triggerData;
    if (data.action !== undefined) updateData.action = data.action;
    if (data.actionData !== undefined) updateData.actionData = data.actionData;
    if (data.isActive !== undefined) updateData.isActive = data.isActive;

    return automationRepository.update(id, updateData);
  },

  async remove(id) {
    await this.getById(id);
    await automationRepository.softDelete(id);
    return { id, deleted: true };
  },

  async processInboundMessage({ lead, message, userId = null }) {
    const [rules, automationSettings, businessSettings] = await Promise.all([
      automationRepository.findAll({ activeOnly: true }),
      settingsService.getAutomationSettings(),
      settingsService.getBusinessSettings(),
    ]);

    if (automationSettings.autoContactedOnReply && lead.status === 'NEW' && message.direction === 'INBOUND') {
      await leadService.updateStatus(lead.id, 'CONTACTED', userId).catch(() => {});
    }

    for (const rule of rules) {
      try {
        await this.executeRule(rule, { lead, message, businessSettings });
      } catch {
        // Non-blocking automation
      }
    }

    if (
      businessSettings.afterHoursAutoReply &&
      message.direction === 'INBOUND' &&
      !settingsService.isWithinBusinessHours(businessSettings)
    ) {
      const body = businessSettings.afterHoursMessage;

      if (body) {
        await whatsappService.sendTextMessage(lead.phone, body, lead.replySessionId).catch(() => {});
      }
    }
  },

  async executeRule(rule, { lead, message, businessSettings }) {
    const triggerData = rule.triggerData ?? {};
    const actionData = rule.actionData ?? {};

    let matched = false;

    switch (rule.trigger) {
      case 'NEW_MESSAGE':
        matched = message.direction === 'INBOUND';
        break;
      case 'KEYWORD': {
        const keywords = triggerData.keywords ?? [];
        const body = (message.body ?? '').toLowerCase();
        matched = keywords.some((kw) => body.includes(String(kw).toLowerCase()));
        break;
      }
      case 'AFTER_HOURS':
        matched =
          message.direction === 'INBOUND' &&
          !settingsService.isWithinBusinessHours(businessSettings);
        break;
      default:
        matched = false;
    }

    if (!matched) return;

    switch (rule.action) {
      case 'SET_STATUS':
        if (actionData.status) {
          await leadService.updateStatus(lead.id, actionData.status, null);
        }
        break;
      case 'ADD_LABEL':
        if (actionData.labelId) {
          await labelService.addToLead(lead.id, actionData.labelId, null);
        }
        break;
      case 'CREATE_TASK':
        await taskService.create(
          {
            leadId: lead.id,
            title: actionData.title ?? 'Follow up',
            dueAt: actionData.dueInHours
              ? new Date(Date.now() + actionData.dueInHours * 3600000).toISOString()
              : null,
            priority: actionData.priority ?? 'MEDIUM',
          },
          null,
        );
        break;
      case 'AUTO_REPLY':
        if (actionData.body) {
          const text = renderTemplate(actionData.body, {
            name: lead.name ?? '',
            phone: lead.phone,
            company: lead.company ?? '',
          });
          await whatsappService.sendTextMessage(lead.phone, text, lead.replySessionId);
        }
        break;
      default:
        break;
    }
  },
};
