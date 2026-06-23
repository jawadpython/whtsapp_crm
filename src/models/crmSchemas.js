import { z } from 'zod';
import {
  AUTOMATION_ACTIONS,
  AUTOMATION_TRIGGERS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  USER_ROLES,
} from '../utils/constants.js';
import { paginationSchema } from './commonSchemas.js';

export const labelSchema = z.object({
  name: z.string().trim().min(1).max(50),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
});

export const updateLabelSchema = labelSchema.partial().refine((d) => Object.keys(d).length > 0, {
  message: 'At least one field must be provided',
});

export const templateSchema = z.object({
  title: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(4096),
  category: z.string().trim().max(50).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const updateTemplateSchema = templateSchema.partial().refine((d) => Object.keys(d).length > 0, {
  message: 'At least one field must be provided',
});

export const createTaskSchema = z.object({
  leadId: z.number().int().positive(),
  title: z.string().trim().min(1).max(255),
  assignedToId: z.number().int().positive().optional().nullable(),
  dueAt: z.string().datetime().optional().nullable(),
  priority: z.enum(TASK_PRIORITIES).default('MEDIUM'),
});

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(255).optional(),
    assignedToId: z.number().int().positive().optional().nullable(),
    dueAt: z.string().datetime().optional().nullable(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    status: z.enum(TASK_STATUSES).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'At least one field must be provided',
  });

export const taskListQuerySchema = paginationSchema.extend({
  status: z.enum(TASK_STATUSES).optional(),
  assignedTo: z.coerce.number().int().positive().optional(),
  leadId: z.coerce.number().int().positive().optional(),
  overdue: z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((v) => v === 'true' || v === '1'),
}).transform(({ assignedTo, ...rest }) => ({
  ...rest,
  assignedToId: assignedTo,
}));

export const createUserSchema = z.object({
  email: z.string().email().max(255),
  name: z.string().trim().min(1).max(100),
  password: z.string().min(8).max(128),
  role: z.enum(USER_ROLES).default('AGENT'),
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    role: z.enum(USER_ROLES).optional(),
    isActive: z.boolean().optional(),
    password: z.string().min(8).max(128).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'At least one field must be provided',
  });

export const automationRuleSchema = z.object({
  name: z.string().trim().min(1).max(100),
  trigger: z.enum(AUTOMATION_TRIGGERS),
  triggerData: z.record(z.unknown()).optional().nullable(),
  action: z.enum(AUTOMATION_ACTIONS),
  actionData: z.record(z.unknown()).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const updateAutomationRuleSchema = automationRuleSchema.partial().refine(
  (d) => Object.keys(d).length > 0,
  { message: 'At least one field must be provided' },
);

export const businessSettingsSchema = z.object({
  timezone: z.string().optional(),
  hoursStart: z.string().optional(),
  hoursEnd: z.string().optional(),
  days: z.array(z.number().int().min(0).max(6)).optional(),
  afterHoursAutoReply: z.boolean().optional(),
  afterHoursMessage: z.string().max(1000).optional(),
  companyName: z.string().max(100).optional(),
});

export const automationSettingsSchema = z.object({
  autoContactedOnReply: z.boolean().optional(),
  autoAssignEnabled: z.boolean().optional(),
});

export const pipelineStageSchema = z.object({
  name: z.string().trim().min(1).max(50),
  key: z.string().trim().min(1).max(40).optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  sortOrder: z.number().int().min(0).optional(),
  isWon: z.boolean().optional(),
  isLost: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const updatePipelineStageSchema = pipelineStageSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: 'At least one field must be provided' },
);

export const pipelineStageReorderSchema = z.object({
  order: z.array(z.number().int().positive()).min(1),
});

export const pipelineQuerySchema = z.object({
  whatsappSessionId: z.coerce.number().int().positive().optional(),
});
