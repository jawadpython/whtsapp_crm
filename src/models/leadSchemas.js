import { z } from 'zod';
import { paginationSchema } from './commonSchemas.js';

const leadStatusSchema = z.string().trim().min(1).max(50);

const sortFieldMap = {
  created_at: 'createdAt',
  last_message_at: 'lastMessageAt',
  name: 'name',
  status: 'status',
  phone: 'phone',
};

const parseSort = (value) => {
  const [field, direction] = value.split(':');

  if (!sortFieldMap[field] || !['asc', 'desc'].includes(direction)) {
    return null;
  }

  return { field: sortFieldMap[field], direction };
};

export const createLeadSchema = z.object({
  phone: z.string().min(8).max(20),
  name: z.string().min(1).max(255).optional().nullable(),
  email: z.string().email().max(255).optional().nullable(),
  company: z.string().min(1).max(255).optional().nullable(),
  source: z.string().min(1).max(50).default('manual'),
  assignedToId: z.number().int().positive().optional().nullable(),
  status: leadStatusSchema.default('NEW'),
});

export const updateLeadSchema = z
  .object({
    phone: z.string().min(8).max(20).optional(),
    name: z.string().min(1).max(255).optional().nullable(),
    email: z.string().email().max(255).optional().nullable(),
    company: z.string().min(1).max(255).optional().nullable(),
    source: z.string().min(1).max(50).optional(),
    assignedToId: z.number().int().positive().optional().nullable(),
    replySessionId: z.number().int().positive().optional().nullable(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const updateLeadStatusSchema = z.object({
  status: leadStatusSchema,
});

const listFiltersSchema = paginationSchema.extend({
  q: z.string().trim().min(1).max(100).optional(),
  status: leadStatusSchema.optional(),
  assignedTo: z.coerce.number().int().positive().optional(),
  labelId: z.coerce.number().int().positive().optional(),
  source: z.string().trim().min(1).max(50).optional(),
  unreadOnly: z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  mine: z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  unassigned: z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  whatsappSessionId: z.coerce.number().int().positive().optional(),
  sort: z
    .string()
    .regex(/^(created_at|last_message_at|name|status|phone):(asc|desc)$/)
    .default('last_message_at:desc')
    .transform((value) => parseSort(value)),
});

export const listLeadsQuerySchema = listFiltersSchema.transform(({ assignedTo, sort, ...rest }) => ({
  ...rest,
  assignedToId: assignedTo,
  orderBy: { [sort.field]: sort.direction },
}));

export const inboxQuerySchema = listFiltersSchema.transform(({ assignedTo, sort, ...rest }) => ({
  ...rest,
  assignedToId: assignedTo,
  orderBy: { [sort.field]: sort.direction },
}));

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1).max(4096),
  replySessionId: z.number().int().positive().optional(),
});

export const noteSchema = z.object({
  content: z.string().trim().min(1).max(5000),
});

export const updateNoteSchema = z.object({
  content: z.string().trim().min(1).max(5000),
});
