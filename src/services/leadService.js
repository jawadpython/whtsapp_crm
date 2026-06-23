import { Prisma } from '@prisma/client';
import { leadRepository } from '../repositories/leadRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import { whatsappSessionRepository } from '../repositories/whatsappSessionRepository.js';
import { activityService } from './activityService.js';
import { pipelineStageService } from './pipelineStageService.js';
import { AppError } from '../utils/AppError.js';
import { ACTIVITY_TYPES, CRM_EVENT_TYPES, ERROR_CODES } from '../utils/constants.js';
import { eventBus } from '../utils/eventBus.js';
import { normalizePhone, isPlaceholderLeadPhone } from '../utils/phoneNormalizer.js';
import {
  sanitizeContactName,
  shouldReplaceLeadName,
} from '../utils/contactName.js';
import { businessNameBlocklistService } from './businessNameBlocklistService.js';

const getStatusLabel = async (status) => pipelineStageService.getLabel(status);

const ensureLeadExists = async (id) => {
  const lead = await leadRepository.findById(id);

  if (!lead) {
    throw new AppError('Lead not found', 404, ERROR_CODES.NOT_FOUND);
  }

  return lead;
};

const validateAssignee = async (assignedToId) => {
  if (assignedToId === null || assignedToId === undefined) {
    return;
  }

  const user = await userRepository.findActiveById(assignedToId);

  if (!user) {
    throw new AppError('Assigned user not found or inactive', 404, ERROR_CODES.NOT_FOUND);
  }
};

const buildPagination = (page, limit, total) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit) || 1,
});

export const leadService = {
  async list(query) {
    const { page, limit, q, status, assignedToId, source, orderBy } = query;
    const skip = (page - 1) * limit;

    const { items, total } = await leadRepository.findMany({
      filters: { q, status, assignedToId, source },
      skip,
      take: limit,
      orderBy,
    });

    return {
      items,
      meta: buildPagination(page, limit, total),
    };
  },

  async getById(id) {
    return ensureLeadExists(id);
  },

  async create(data, userId) {
    const phone = normalizePhone(data.phone);
    await validateAssignee(data.assignedToId);

    const status = data.status ?? (await pipelineStageService.getDefaultStatusKey());
    await pipelineStageService.validateStatusKey(status);

    const existingLead = await leadRepository.findByPhone(phone);

    if (existingLead) {
      throw new AppError('A lead with this phone number already exists', 409, ERROR_CODES.CONFLICT);
    }

    try {
      const lead = await leadRepository.create({
        phone,
        name: data.name ?? null,
        email: data.email ?? null,
        company: data.company ?? null,
        status,
        source: data.source ?? 'manual',
        assignedToId: data.assignedToId ?? null,
      });

      await activityService.log({
        leadId: lead.id,
        userId,
        type: ACTIVITY_TYPES.LEAD_CREATED,
        description: `Lead manually created: ${phone}`,
        metadata: {
          phone,
          name: lead.name,
          source: lead.source,
          status: lead.status,
        },
      });

      return lead;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new AppError('A lead with this phone number already exists', 409, ERROR_CODES.CONFLICT);
      }

      throw error;
    }
  },

  async update(id, data, userId) {
    const existingLead = await ensureLeadExists(id);

    const updateData = {};

    if (data.phone !== undefined) {
      const phone = normalizePhone(data.phone);

      if (phone !== existingLead.phone) {
        const phoneConflict = await leadRepository.findByPhone(phone);

        if (phoneConflict && phoneConflict.id !== id) {
          throw new AppError('A lead with this phone number already exists', 409, ERROR_CODES.CONFLICT);
        }

        updateData.phone = phone;
      }
    }

    if (data.name !== undefined) updateData.name = data.name;
    if (data.email !== undefined) updateData.email = data.email;
    if (data.company !== undefined) updateData.company = data.company;
    if (data.source !== undefined) updateData.source = data.source;

    if (data.assignedToId !== undefined) {
      await validateAssignee(data.assignedToId);
      updateData.assignedToId = data.assignedToId;
    }

    if (data.replySessionId !== undefined) {
      if (data.replySessionId === null) {
        updateData.replySessionId = null;
      } else {
        const session = await whatsappSessionRepository.findById(data.replySessionId);

        if (!session) {
          throw new AppError('WhatsApp account not found', 404, ERROR_CODES.NOT_FOUND);
        }

        updateData.replySessionId = data.replySessionId;
      }
    }

    try {
      const lead = await leadRepository.update(id, updateData);

      if (!lead) {
        throw new AppError('Lead not found', 404, ERROR_CODES.NOT_FOUND);
      }

      await activityService.log({
        leadId: lead.id,
        userId,
        type: ACTIVITY_TYPES.LEAD_UPDATED,
        description: `Lead updated: ${lead.phone}`,
        metadata: {
          changes: updateData,
        },
      });

      eventBus.emitCrmEvent(CRM_EVENT_TYPES.LEAD_UPDATED, { lead });

      return lead;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new AppError('A lead with this phone number already exists', 409, ERROR_CODES.CONFLICT);
      }

      throw error;
    }
  },

  async updateStatus(id, status, userId) {
    const existingLead = await ensureLeadExists(id);
    await pipelineStageService.validateStatusKey(status);

    if (existingLead.status === status) {
      return existingLead;
    }

    const lead = await leadRepository.update(id, { status });

    if (!lead) {
      throw new AppError('Lead not found', 404, ERROR_CODES.NOT_FOUND);
    }

    const [previousLabel, nextLabel] = await Promise.all([
      getStatusLabel(existingLead.status),
      getStatusLabel(status),
    ]);

    await activityService.log({
      leadId: lead.id,
      userId,
      type: ACTIVITY_TYPES.STATUS_CHANGED,
      description: `Lead status changed from ${previousLabel} to ${nextLabel}`,
      metadata: {
        previousStatus: existingLead.status,
        newStatus: status,
      },
    });

    eventBus.emitCrmEvent(CRM_EVENT_TYPES.LEAD_UPDATED, { lead });

    return lead;
  },

  async remove(id, userId) {
    const existingLead = await ensureLeadExists(id);

    const deleted = await leadRepository.softDelete(id);

    if (!deleted) {
      throw new AppError('Lead not found', 404, ERROR_CODES.NOT_FOUND);
    }

    await activityService.log({
      leadId: existingLead.id,
      userId,
      type: ACTIVITY_TYPES.LEAD_DELETED,
      description: `Lead deleted: ${existingLead.phone}`,
      metadata: {
        phone: existingLead.phone,
        name: existingLead.name,
        status: existingLead.status,
      },
    });

    return { id: existingLead.id, deleted: true };
  },

  async findByPhone(phone) {
    const normalizedPhone = normalizePhone(phone);
    return leadRepository.findByPhone(normalizedPhone);
  },

  async setReplySession(leadId, replySessionId) {
    await ensureLeadExists(leadId);

    if (!replySessionId) {
      return leadRepository.update(leadId, { replySessionId: null });
    }

    const session = await whatsappSessionRepository.findById(replySessionId);

    if (!session) {
      throw new AppError('WhatsApp account not found', 404, ERROR_CODES.NOT_FOUND);
    }

    return leadRepository.update(leadId, { replySessionId });
  },

  async findOrCreateByPhone(phone, name = null, options = {}) {
    const { replySessionId = null, skipLeadActivity = false } = options;
    const normalizedPhone = normalizePhone(phone);

    if (isPlaceholderLeadPhone(normalizedPhone)) {
      throw new AppError('Cannot create lead for unresolved WhatsApp contact', 400, ERROR_CODES.VALIDATION_ERROR);
    }

    const sanitizedName = sanitizeContactName(name, normalizedPhone);
    const existingLead = await leadRepository.findByPhone(normalizedPhone);

    if (existingLead) {
      const nameUpdate = shouldReplaceLeadName(existingLead.name, sanitizedName, normalizedPhone);

      const updateData = {};

      if (nameUpdate.replace) {
        updateData.name = nameUpdate.name;
      }

      if (replySessionId && !existingLead.replySessionId) {
        updateData.replySessionId = replySessionId;
      }

      if (Object.keys(updateData).length) {
        const updatedLead = await leadRepository.update(existingLead.id, updateData);
        return { lead: updatedLead ?? existingLead, isNew: false };
      }

      return { lead: existingLead, isNew: false };
    }

    try {
      const lead = await leadRepository.create({
        phone: normalizedPhone,
        name: sanitizedName,
        status: 'NEW',
        source: 'whatsapp',
        replySessionId,
      });

      if (!skipLeadActivity) {
        await activityService.log({
          leadId: lead.id,
          type: ACTIVITY_TYPES.LEAD_CREATED,
          description: `New lead created from WhatsApp: ${normalizedPhone}`,
          metadata: {
            phone: normalizedPhone,
            name: sanitizedName,
            source: 'whatsapp',
          },
        });
      }

      return { lead, isNew: true };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const lead = await leadRepository.findByPhone(normalizedPhone);

        if (lead) {
          return { lead, isNew: false };
        }
      }

      throw error;
    }
  },

  async touchLastMessage(leadId, messageTimestamp, name = null) {
    const lead = await leadRepository.findById(leadId);

    if (!lead) {
      return null;
    }

    const updateData = { lastMessageAt: messageTimestamp };
    const nameUpdate = shouldReplaceLeadName(lead.name, name, lead.phone);

    if (nameUpdate.replace) {
      updateData.name = nameUpdate.name;
    }

    return leadRepository.update(leadId, updateData);
  },

  async repairContactNames() {
    await businessNameBlocklistService.refresh().catch(() => {});

    const leads = await leadRepository.findAllForNameRepair();
    let cleared = 0;
    let kept = 0;

    for (const lead of leads) {
      const sanitized = sanitizeContactName(lead.name, lead.phone);

      if (lead.name && !sanitized) {
        await leadRepository.update(lead.id, { name: null });
        cleared += 1;
      } else if (sanitized && sanitized !== lead.name) {
        await leadRepository.update(lead.id, { name: sanitized });
        cleared += 1;
      } else {
        kept += 1;
      }
    }

    return { total: leads.length, cleared, kept };
  },
};
