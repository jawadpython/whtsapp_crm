import { z } from 'zod';
import { paginationSchema } from './commonSchemas.js';

export const activityQuerySchema = paginationSchema;

export const recentMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
