import { Types } from 'mongoose';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { WaMessageLogModel, type IWaMessageLog } from './waMessageLog.model';

/** One AiSensy send as the log shows it, the detail view and a person's list alike. */
export const toLogRow = (doc: IWaMessageLog) => ({
  id: String(doc._id),
  event_key: doc.event_key,
  campaign: doc.campaign,
  category: doc.category,
  audience: doc.audience,
  entity_id: doc.entity_id ?? '',
  recipient_user_id: doc.recipient_user_id ? String(doc.recipient_user_id) : null,
  destination: doc.destination ?? '',
  status: doc.status,
  reason: doc.reason ?? '',
  params: doc.params ?? [],
  media_url: doc.media_url ?? '',
  media_filename: doc.media_filename ?? '',
  submitted_message_id: doc.submitted_message_id ?? '',
  template_category: doc.template_category ?? '',
  msg_rate: doc.msg_rate ?? 0,
  duration_ms: doc.duration_ms ?? 0,
  created_at: doc.created_at.toISOString(),
});

export const USER_LOG_TABLE: TableEntityConfig = {
  searchFields: ['event_key', 'campaign', 'reason'],
  sortFields: { created_at: 'created_at', status: 'status', event_key: 'event_key' },
  filterFields: { status: { type: 'enum' }, event_key: { type: 'string' }, category: { type: 'enum' }, created_at: { type: 'date' } },
  defaultSort: { created_at: -1 },
};

/** Every WhatsApp template message sent (or held back) to one person, newest first — Admin › Users › WhatsApp. */
export async function userWhatsappLog(userId: string, query: TableQueryInput | null | undefined) {
  if (!Types.ObjectId.isValid(userId)) return { rows: [], total: 0, page: 1, page_size: query?.page_size ?? 25 };
  const { docs, total, page, page_size } = await runTableQuery<IWaMessageLog>(WaMessageLogModel, { recipient_user_id: new Types.ObjectId(userId) }, query, USER_LOG_TABLE);
  return { rows: docs.map(toLogRow), total, page, page_size };
}
