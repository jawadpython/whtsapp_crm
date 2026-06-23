import { pipelineStageRepository } from '../repositories/pipelineStageRepository.js';
import { leadRepository } from '../repositories/leadRepository.js';
import { AppError } from '../utils/AppError.js';
import { DEFAULT_PIPELINE_STAGES, ERROR_CODES } from '../utils/constants.js';

const slugifyStageKey = (name, fallback = 'STAGE') => {
  const key = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);

  return key || fallback;
};

const buildUniqueKey = async (name) => {
  const base = slugifyStageKey(name);
  let candidate = base;
  let suffix = 2;

  while (await pipelineStageRepository.findByKey(candidate)) {
    candidate = `${base}_${suffix}`;
    suffix += 1;
  }

  return candidate;
};

export const pipelineStageService = {
  async list({ activeOnly = false } = {}) {
    return pipelineStageRepository.findAll({ activeOnly });
  },

  async ensureDefaults() {
    const existing = await pipelineStageRepository.findAll();

    if (existing.length) {
      return existing;
    }

    await Promise.all(
      DEFAULT_PIPELINE_STAGES.map((stage, index) =>
        pipelineStageRepository.create({
          key: stage.key,
          name: stage.name,
          color: stage.color,
          sortOrder: index,
          isWon: stage.isWon ?? false,
          isLost: stage.isLost ?? false,
          isActive: true,
        }),
      ),
    );

    return pipelineStageRepository.findAll();
  },

  async getActiveKeys() {
    await this.ensureDefaults();
    const stages = await pipelineStageRepository.findAll({ activeOnly: true });
    return stages.map((stage) => stage.key);
  },

  async getLabel(key) {
    await this.ensureDefaults();
    const stage = await pipelineStageRepository.findByKey(key);
    return stage?.name ?? key;
  },

  async validateStatusKey(key) {
    await this.ensureDefaults();
    const stage = await pipelineStageRepository.findByKey(key);

    if (!stage || !stage.isActive) {
      throw new AppError('Invalid pipeline stage', 400, ERROR_CODES.VALIDATION_ERROR);
    }

    return stage;
  },

  async getDefaultStatusKey() {
    await this.ensureDefaults();
    const stage = await pipelineStageRepository.findDefault();
    return stage?.key ?? DEFAULT_PIPELINE_STAGES[0].key;
  },

  async create(data) {
    await this.ensureDefaults();

    const name = data.name.trim();
    const key = data.key ? slugifyStageKey(data.key) : await buildUniqueKey(name);
    const existing = await pipelineStageRepository.findByKey(key);

    if (existing) {
      throw new AppError('A pipeline stage with this key already exists', 409, ERROR_CODES.CONFLICT);
    }

    const stages = await pipelineStageRepository.findAll({ activeOnly: true });
    const sortOrder =
      data.sortOrder ?? (stages.length ? Math.max(...stages.map((s) => s.sortOrder)) + 1 : 0);

    return pipelineStageRepository.create({
      key,
      name,
      color: data.color ?? '#2563eb',
      sortOrder,
      isWon: data.isWon ?? false,
      isLost: data.isLost ?? false,
      isActive: data.isActive ?? true,
    });
  },

  async update(id, data) {
    const stage = await pipelineStageRepository.findById(id);

    if (!stage) {
      throw new AppError('Pipeline stage not found', 404, ERROR_CODES.NOT_FOUND);
    }

    const updateData = {};

    if (data.name !== undefined) updateData.name = data.name.trim();
    if (data.color !== undefined) updateData.color = data.color;
    if (data.sortOrder !== undefined) updateData.sortOrder = data.sortOrder;
    if (data.isWon !== undefined) updateData.isWon = data.isWon;
    if (data.isLost !== undefined) updateData.isLost = data.isLost;
    if (data.isActive !== undefined) updateData.isActive = data.isActive;

    if (updateData.isWon) updateData.isLost = false;
    if (updateData.isLost) updateData.isWon = false;

    return pipelineStageRepository.update(id, updateData);
  },

  async reorder(order) {
    await this.ensureDefaults();

    await Promise.all(
      order.map((id, index) => pipelineStageRepository.update(id, { sortOrder: index })),
    );

    return pipelineStageRepository.findAll({ activeOnly: true });
  },

  async remove(id) {
    const stage = await pipelineStageRepository.findById(id);

    if (!stage) {
      throw new AppError('Pipeline stage not found', 404, ERROR_CODES.NOT_FOUND);
    }

    const activeCount = await pipelineStageRepository.countActive();

    if (activeCount <= 1) {
      throw new AppError('At least one pipeline stage is required', 400, ERROR_CODES.VALIDATION_ERROR);
    }

    const leadCount = await leadRepository.countByStatus(stage.key);

    if (leadCount > 0) {
      throw new AppError(
        `Cannot delete stage with ${leadCount} lead(s). Move those leads to another stage first.`,
        409,
        ERROR_CODES.CONFLICT,
      );
    }

    await pipelineStageRepository.softDelete(id);
    return { id, deleted: true };
  },
};
