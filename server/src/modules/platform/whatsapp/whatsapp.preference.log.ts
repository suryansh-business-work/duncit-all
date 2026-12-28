import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { WaPreferenceEventModel, type IWaPreferenceEvent } from './waPreference.model';
import { whatsappPreferenceService } from './whatsapp.preference.service';

/**
 * Who switched WhatsApp messages off or back on — the WhatsApp half of the
 * Communications console's Mail Preferences page. Keyed by number, because that
 * is what a WhatsApp consent belongs to; the account is named when there is one.
 */

const HISTORY_LIMIT = 100;

const LOG_CONFIG: TableEntityConfig = {
  searchFields: ['destination', 'category', 'source_detail'],
  sortFields: {
    destination: 'destination',
    category: 'category',
    enabled: 'enabled',
    source: 'source',
    trigger: 'trigger',
    reason: 'reason',
    created_at: 'created_at',
  },
  filterFields: {
    destination: { type: 'string' },
    category: { type: 'enum' },
    enabled: { type: 'boolean' },
    source: { type: 'string' },
    trigger: { type: 'enum' },
    reason: { type: 'enum' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

type EventDoc = Omit<IWaPreferenceEvent, '_id'> & { _id: unknown };

interface NamedUser {
  _id: unknown;
  profile?: { first_name?: string | null; last_name?: string | null } | null;
}

async function namesFor(ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const users = await UserModel.find({ _id: { $in: ids } })
    .select('profile.first_name profile.last_name')
    .lean<NamedUser[]>();
  return new Map(
    users.map((user) => [
      String(user._id),
      [user.profile?.first_name, user.profile?.last_name].filter(Boolean).join(' '),
    ])
  );
}

async function toLogs(docs: readonly EventDoc[]) {
  const names = await namesFor(docs.map((doc) => (doc.user_id ? String(doc.user_id) : '')).filter(Boolean));
  return docs.map((doc) => ({
    id: String(doc._id),
    destination: doc.destination,
    user_id: doc.user_id ? String(doc.user_id) : null,
    user_name: names.get(String(doc.user_id)) ?? '',
    category: doc.category,
    enabled: doc.enabled,
    source: doc.source ?? '',
    source_detail: doc.source_detail ?? '',
    trigger: doc.trigger ?? '',
    reason: doc.reason ?? '',
    reason_at: doc.reason_at?.toISOString() ?? null,
    wording: doc.wording ?? '',
    wording_version: doc.wording_version ?? '',
    created_at: doc.created_at?.toISOString() ?? null,
  }));
}

export const whatsappPreferenceLog = {
  /** Every switch anyone has ever flipped, newest first. */
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<EventDoc>(
      WaPreferenceEventModel,
      {},
      input,
      LOG_CONFIG
    );
    return { rows: await toLogs(docs), total, page, page_size };
  },

  /** One change in full: the row, the number's switches today, and its whole history. */
  async detail(id: string) {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await WaPreferenceEventModel.findById(id).lean<EventDoc>();
    if (!doc) return null;
    const [preference, history] = await Promise.all([
      whatsappPreferenceService.forDestination(doc.destination),
      WaPreferenceEventModel.find({ destination: doc.destination })
        .sort({ created_at: -1, _id: -1 })
        .limit(HISTORY_LIMIT)
        .lean<EventDoc[]>(),
    ]);
    const [log] = await toLogs([doc]);
    return { log, preference, history: await toLogs(history) };
  },
};
