import { logs } from '@observability/log';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import type { WhatsappProvider } from '../automation.model';
import { BotEventModel, type BotEventDoc, type BotEventType } from './bot.model';

/**
 * The bot log: one row per thing that happened, written and read here only.
 *
 * Writing never fails the caller — a bot that answered must not throw because
 * its log line could not be stored — but a failed write is itself logged, so a
 * gap in the log is never silent.
 */

const TEXT_CAP = 300;
const DETAIL_CAP = 500;

export interface BotEventInput {
  provider: WhatsappProvider;
  account_key: string;
  contact_key: string;
  type: BotEventType;
  reason?: string;
  flow_id?: string;
  flow_name?: string;
  run_id?: string;
  text?: string;
  detail?: string;
}

export async function recordBotEvent(input: BotEventInput): Promise<void> {
  try {
    await BotEventModel.create({
      ...input,
      text: (input.text ?? '').slice(0, TEXT_CAP),
      detail: (input.detail ?? '').slice(0, DETAIL_CAP),
    });
  } catch (error) {
    logs.server.warn('whatsapp-bot', 'event', { error, type: input.type, provider: input.provider });
  }
}

const EVENT_TABLE: TableEntityConfig = {
  searchFields: ['contact_key', 'flow_name', 'text', 'detail', 'reason'],
  sortFields: { created_at: 'created_at', type: 'type', flow_name: 'flow_name' },
  filterFields: {
    type: { type: 'enum' },
    reason: { type: 'enum' },
    account_key: { type: 'string' },
    flow_id: { type: 'string' },
    contact_key: { type: 'string' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export const toBotEventRow = (doc: BotEventDoc) => ({
  id: String(doc._id),
  provider: doc.provider,
  account_key: doc.account_key,
  contact_key: doc.contact_key,
  type: doc.type,
  reason: doc.reason,
  flow_id: doc.flow_id,
  flow_name: doc.flow_name,
  run_id: doc.run_id,
  text: doc.text,
  detail: doc.detail,
  created_at: new Date(doc.created_at).toISOString(),
});

/** One provider's log, newest first, through the shared table query. */
export async function botEventsTable(provider: WhatsappProvider, input?: TableQueryInput | null) {
  const { docs, total, page, page_size } = await runTableQuery<BotEventDoc>(BotEventModel, { provider }, input, EVENT_TABLE);
  return { rows: docs.map(toBotEventRow), total, page, page_size };
}
