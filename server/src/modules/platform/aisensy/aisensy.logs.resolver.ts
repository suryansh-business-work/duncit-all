import type { GraphQLContext } from '@context';
import { LOGS_READER, requireRole } from '@middleware/rbac';
import {
  listAisensyApiLogs,
  listAisensyWebhookLogs,
  type AisensyApiLogFilter,
  type AisensyWebhookLogFilter,
  type PageArgs,
} from './aisensy.logs.service';

/**
 * Who may read the AiSensy logs: whoever manages AiSensy in the Tech portal
 * (aisensy.resolver) and whoever reads the WhatsApp message log in the
 * Communications and Logs consoles (whatsapp.resolver's LOG_READ) — without its
 * city admins, because these logs are platform-wide, not one city's.
 */
export const AISENSY_LOG_READERS = ['SUPER_ADMIN', 'TECH_MANAGER', 'COMMUNICATIONS_MANAGER', LOGS_READER] as const;

export const aisensyLogResolvers = {
  Query: {
    aisensyApiLogs: (_p: unknown, args: PageArgs & { filter?: AisensyApiLogFilter | null }, ctx: GraphQLContext) => {
      requireRole(ctx, AISENSY_LOG_READERS);
      return listAisensyApiLogs(args.filter, args);
    },
    aisensyWebhookLogs: (_p: unknown, args: PageArgs & { filter?: AisensyWebhookLogFilter | null }, ctx: GraphQLContext) => {
      requireRole(ctx, AISENSY_LOG_READERS);
      return listAisensyWebhookLogs(args.filter, args);
    },
  },
};
