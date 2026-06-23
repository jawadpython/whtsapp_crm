import { taskRepository } from '../repositories/taskRepository.js';
import { leadRepository } from '../repositories/leadRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import { activityService } from './activityService.js';
import { eventBus } from '../utils/eventBus.js';
import { AppError } from '../utils/AppError.js';
import { ACTIVITY_TYPES, CRM_EVENT_TYPES, ERROR_CODES } from '../utils/constants.js';

const buildPagination = (page, limit, total) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit) || 1,
});

const validateAssignee = async (assignedToId) => {
  if (!assignedToId) return;

  const user = await userRepository.findActiveById(assignedToId);

  if (!user) {
    throw new AppError('Assigned user not found', 404, ERROR_CODES.NOT_FOUND);
  }
};

export const taskService = {
  async list(query) {
    const { page, limit, status, assignedToId, leadId, overdue } = query;
    const skip = (page - 1) * limit;

    const { items, total } = await taskRepository.findMany({
      filters: { status, assignedToId, leadId, overdue },
      skip,
      take: limit,
    });

    return {
      items,
      meta: buildPagination(page, limit, total),
    };
  },

  async getById(id) {
    const task = await taskRepository.findById(id);

    if (!task) {
      throw new AppError('Task not found', 404, ERROR_CODES.NOT_FOUND);
    }

    return task;
  },

  async create(data, userId) {
    const lead = await leadRepository.findById(data.leadId);

    if (!lead) {
      throw new AppError('Lead not found', 404, ERROR_CODES.NOT_FOUND);
    }

    await validateAssignee(data.assignedToId);

    const task = await taskRepository.create({
      leadId: data.leadId,
      assignedToId: data.assignedToId ?? userId,
      title: data.title.trim(),
      dueAt: data.dueAt ? new Date(data.dueAt) : null,
      priority: data.priority ?? 'MEDIUM',
      status: 'PENDING',
      createdById: userId,
    });

    await activityService.log({
      leadId: task.leadId,
      userId,
      type: ACTIVITY_TYPES.TASK_CREATED,
      description: `Task created: ${task.title}`,
      metadata: { taskId: task.id },
    });

    eventBus.emitCrmEvent(CRM_EVENT_TYPES.TASK_UPDATED, { task });

    return task;
  },

  async update(id, data, userId) {
    const existing = await this.getById(id);
    const updateData = {};

    if (data.title !== undefined) updateData.title = data.title.trim();
    if (data.dueAt !== undefined) updateData.dueAt = data.dueAt ? new Date(data.dueAt) : null;
    if (data.priority !== undefined) updateData.priority = data.priority;

    if (data.assignedToId !== undefined) {
      await validateAssignee(data.assignedToId);
      updateData.assignedToId = data.assignedToId;
    }

    if (data.status !== undefined) {
      updateData.status = data.status;

      if (data.status === 'COMPLETED') {
        updateData.completedAt = new Date();
      } else if (existing.status === 'COMPLETED') {
        updateData.completedAt = null;
      }
    }

    const task = await taskRepository.update(id, updateData);

    if (data.status === 'COMPLETED') {
      await activityService.log({
        leadId: task.leadId,
        userId,
        type: ACTIVITY_TYPES.TASK_COMPLETED,
        description: `Task completed: ${task.title}`,
        metadata: { taskId: task.id },
      });
    }

    eventBus.emitCrmEvent(CRM_EVENT_TYPES.TASK_UPDATED, { task });

    return task;
  },

  async remove(id) {
    await this.getById(id);
    await taskRepository.softDelete(id);
    return { id, deleted: true };
  },

  async countOverdue(assignedToId = null) {
    return taskRepository.countOverdue(assignedToId);
  },
};
