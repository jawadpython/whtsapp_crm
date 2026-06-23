import { pipelineService } from '../services/pipelineService.js';
import { pipelineStageService } from '../services/pipelineStageService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const pipelineController = {
  async getBoard(_req, res, next) {
    try {
      const board = await pipelineService.getBoard();
      return sendSuccess(res, board);
    } catch (error) {
      return next(error);
    }
  },

  async listStages(_req, res, next) {
    try {
      const stages = await pipelineStageService.list({ activeOnly: true });
      return sendSuccess(res, stages);
    } catch (error) {
      return next(error);
    }
  },

  async createStage(req, res, next) {
    try {
      const stage = await pipelineStageService.create(req.body);
      return sendSuccess(res, stage, 201);
    } catch (error) {
      return next(error);
    }
  },

  async updateStage(req, res, next) {
    try {
      const stage = await pipelineStageService.update(Number(req.params.id), req.body);
      return sendSuccess(res, stage);
    } catch (error) {
      return next(error);
    }
  },

  async reorderStages(req, res, next) {
    try {
      const stages = await pipelineStageService.reorder(req.body.order);
      return sendSuccess(res, stages);
    } catch (error) {
      return next(error);
    }
  },

  async removeStage(req, res, next) {
    try {
      const result = await pipelineStageService.remove(Number(req.params.id));
      return sendSuccess(res, result);
    } catch (error) {
      return next(error);
    }
  },
};
