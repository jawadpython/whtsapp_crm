import { noteRepository } from '../repositories/noteRepository.js';
import { leadRepository } from '../repositories/leadRepository.js';
import { activityService } from './activityService.js';
import { AppError } from '../utils/AppError.js';
import { ACTIVITY_TYPES, ERROR_CODES } from '../utils/constants.js';

const ensureLead = async (leadId) => {
  const lead = await leadRepository.findById(leadId);
  if (!lead) {
    throw new AppError('Lead not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return lead;
};

export const noteService = {
  async listByLead(leadId) {
    await ensureLead(leadId);
    return noteRepository.findByLeadId(leadId);
  },

  async create(leadId, content, userId) {
    const lead = await ensureLead(leadId);

    const note = await noteRepository.create({
      leadId,
      userId,
      content: content.trim(),
    });

    await activityService.log({
      leadId: lead.id,
      userId,
      type: ACTIVITY_TYPES.NOTE_ADDED,
      description: 'Note added to lead',
      metadata: { noteId: note.id },
    });

    return note;
  },

  async update(noteId, content, userId) {
    const note = await noteRepository.findById(noteId);

    if (!note) {
      throw new AppError('Note not found', 404, ERROR_CODES.NOT_FOUND);
    }

    const updated = await noteRepository.update(noteId, content.trim());

    await activityService.log({
      leadId: note.leadId,
      userId,
      type: ACTIVITY_TYPES.NOTE_UPDATED,
      description: 'Note updated',
      metadata: { noteId },
    });

    return updated;
  },

  async remove(noteId, userId) {
    const note = await noteRepository.findById(noteId);

    if (!note) {
      throw new AppError('Note not found', 404, ERROR_CODES.NOT_FOUND);
    }

    await noteRepository.softDelete(noteId);

    await activityService.log({
      leadId: note.leadId,
      userId,
      type: ACTIVITY_TYPES.NOTE_DELETED,
      description: 'Note deleted',
      metadata: { noteId },
    });

    return { id: noteId, deleted: true };
  },
};
