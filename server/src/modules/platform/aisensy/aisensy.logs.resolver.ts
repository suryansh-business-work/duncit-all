import type { GraphQLContext } from '@context';
import { LOGS_READER, requireRole } from '@middleware/rbac';
import {
  listAisensyApiLogs,
  aisensyWebhookLogById,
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

/** Text fields added after the log began; rows written before them read as empty. */
const WEBHOOK_TEXT_FIELDS = [
  'processing_status',
  'error',
  'matched_kind',
  'matched_id',
  'delivery_state',
  'receipt_status',
  'wamid',
  'failure_code',
  'failure_reason',
  'event_id',
] as const;

const isoOrNull = (value: unknown): string | null =>
  value instanceof Date ? value.toISOString() : null;

export const aisensyLogResolvers = {
  AisensyWebhookLog: {
    processed_at: (row: { processed_at?: unknown }) =>
      isoOrNull(row.processed_at),
    receipt_at: (row: { receipt_at?: unknown }) => isoOrNull(row.receipt_at),
    processing_ms: (row: { processing_ms?: number | null }) =>
      row.processing_ms ?? 0,
    replay_count: (row: { replay_count?: number | null }) =>
      row.replay_count ?? 0,
    ...Object.fromEntries(
      WEBHOOK_TEXT_FIELDS.map((field) => [
        field,
        (row: Record<string, unknown>) =>
          typeof row[field] === 'string' ? row[field] : '',
      ]),
    ),
  },
  Query: {
    aisensyApiLogs: (_p: unknown, args: PageArgs & { filter?: AisensyApiLogFilter | null }, ctx: GraphQLContext) => {
      requireRole(ctx, AISENSY_LOG_READERS);
      return listAisensyApiLogs(args.filter, args);
    },
    aisensyWebhookLogs: (_p: unknown, args: PageArgs & { filter?: AisensyWebhookLogFilter | null }, ctx: GraphQLContext) => {
      requireRole(ctx, AISENSY_LOG_READERS);
      return listAisensyWebhookLogs(args.filter, args);
    },
    aisensyWebhookLog: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, AISENSY_LOG_READERS);
      return aisensyWebhookLogById(args.id);
    },
  },
};
