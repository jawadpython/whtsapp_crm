import { labelRepository } from '../repositories/labelRepository.js';
import { leadRepository } from '../repositories/leadRepository.js';
import { activityService } from './activityService.js';
import { AppError } from '../utils/AppError.js';
import { ACTIVITY_TYPES, ERROR_CODES } from '../utils/constants.js';

export const labelService = {
  async list() {
    return labelRepository.findAll();
  },

  async create(data) {
    const existing = await labelRepository.findByName(data.name.trim());

    if (existing) {
      throw new AppError('Label already exists', 409, ERROR_CODES.CONFLICT);
    }

    return labelRepository.create({
      name: data.name.trim(),
      color: data.color ?? '#2563eb',
    });
  },

  async update(id, data) {
    const label = await labelRepository.findById(id);

    if (!label) {
      throw new AppError('Label not found', 404, ERROR_CODES.NOT_FOUND);
    }

    return labelRepository.update(id, data);
  },

  async remove(id) {
    const label = await labelRepository.findById(id);

    if (!label) {
      throw new AppError('Label not found', 404, ERROR_CODES.NOT_FOUND);
    }

    await labelRepository.softDelete(id);
    return { id, deleted: true };
  },

  async getLeadLabels(leadId) {
    const lead = await leadRepository.findById(leadId);

    if (!lead) {
      throw new AppError('Lead not found', 404, ERROR_CODES.NOT_FOUND);
    }

    return labelRepository.findByLeadId(leadId);
  },

  async addToLead(leadId, labelId, userId) {
    const lead = await leadRepository.findById(leadId);
    const label = await labelRepository.findById(labelId);

    if (!lead) {
      throw new AppError('Lead not found', 404, ERROR_CODES.NOT_FOUND);
    }

    if (!label) {
      throw new AppError('Label not found', 404, ERROR_CODES.NOT_FOUND);
    }

    const result = await labelRepository.addToLead(leadId, labelId);

    await activityService.log({
      leadId,
      userId,
      type: ACTIVITY_TYPES.LABEL_ADDED,
      description: `Label "${label.name}" added`,
      metadata: { labelId, labelName: label.name },
    });

    return result;
  },

  async removeFromLead(leadId, labelId, userId) {
    const label = await labelRepository.findById(labelId);

    if (!label) {
      throw new AppError('Label not found', 404, ERROR_CODES.NOT_FOUND);
    }

    await labelRepository.removeFromLead(leadId, labelId);

    await activityService.log({
      leadId,
      userId,
      type: ACTIVITY_TYPES.LABEL_REMOVED,
      description: `Label "${label.name}" removed`,
      metadata: { labelId, labelName: label.name },
    });

    return { removed: true };
  },
};
