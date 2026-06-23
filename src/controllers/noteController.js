import { noteService } from '../services/noteService.js';
import { sendSuccess } from '../utils/apiResponse.js';

const getLeadId = (req) => Number(req.params.id ?? req.params.leadId);

export const noteController = {
  async list(req, res, next) {
    try {
      const notes = await noteService.listByLead(getLeadId(req));
      return sendSuccess(res, notes);
    } catch (error) {
      return next(error);
    }
  },

  async create(req, res, next) {
    try {
      const note = await noteService.create(getLeadId(req), req.body.content, req.user.id);
      return sendSuccess(res, note, 201);
    } catch (error) {
      return next(error);
    }
  },

  async update(req, res, next) {
    try {
      const note = await noteService.update(req.params.noteId, req.body.content, req.user.id);
      return sendSuccess(res, note);
    } catch (error) {
      return next(error);
    }
  },

  async remove(req, res, next) {
    try {
      const result = await noteService.remove(req.params.noteId, req.user.id);
      return sendSuccess(res, result);
    } catch (error) {
      return next(error);
    }
  },
};
