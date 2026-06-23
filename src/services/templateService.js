import { templateRepository } from '../repositories/templateRepository.js';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/constants.js';
import { renderTemplate } from '../utils/templateRenderer.js';

export const templateService = {
  async list({ activeOnly = false } = {}) {
    return templateRepository.findAll({ activeOnly });
  },

  async getById(id) {
    const template = await templateRepository.findById(id);

    if (!template) {
      throw new AppError('Template not found', 404, ERROR_CODES.NOT_FOUND);
    }

    return template;
  },

  async create(data, userId) {
    return templateRepository.create({
      title: data.title.trim(),
      body: data.body.trim(),
      category: data.category?.trim() || null,
      isActive: data.isActive ?? true,
      createdById: userId,
    });
  },

  async update(id, data) {
    await this.getById(id);

    const updateData = {};

    if (data.title !== undefined) updateData.title = data.title.trim();
    if (data.body !== undefined) updateData.body = data.body.trim();
    if (data.category !== undefined) updateData.category = data.category?.trim() || null;
    if (data.isActive !== undefined) updateData.isActive = data.isActive;

    return templateRepository.update(id, updateData);
  },

  async remove(id) {
    await this.getById(id);
    await templateRepository.softDelete(id);
    return { id, deleted: true };
  },

  render(template, lead) {
    return renderTemplate(template.body, {
      name: lead?.name ?? '',
      phone: lead?.phone ?? '',
      company: lead?.company ?? '',
      email: lead?.email ?? '',
      status: lead?.status ?? '',
    });
  },
};
