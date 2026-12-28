import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { MAIL_PREFERENCE_CATEGORIES, OPTIONAL_MAIL_CATEGORIES } from './mailPreference.categories';
import { MailPreferenceEventModel, MailPreferenceModel, type IMailPreferenceEvent } from './mailPreference.model';
import { mailPreferenceService } from './mailPreference.service';
import { REF_CAMPAIGN, parsePreferenceRef } from './preferenceChange';

/**
 * What the opt-out log says, for the Communications portal.
 *
 * Two different questions, and they need two different sources. "How many people
 * are unreachable right now" is the state — the preference documents. "What
 * happened this week, to whom, from where" is the history — the event rows. A
 * report built on state alone cannot see somebody who opted out and came back,
 * which is the single most useful thing a campaign can learn about itself.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const MAIL_PREFERENCE_LOG_CONFIG: TableEntityConfig = {
  searchFields: ['email', 'category', 'source_detail'],
  sortFields: {
    email: 'email',
    category: 'category',
    enabled: 'enabled',
    source: 'source',
    trigger: 'trigger',
    reason: 'reason',
    created_at: 'created_at',
  },
  filterFields: {
    category: { type: 'enum' },
    enabled: { type: 'boolean' },
    source: { type: 'string' },
    trigger: { type: 'enum' },
    reason: { type: 'enum' },
    email: { type: 'string' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

/** The window the report reads, never the number the client sent. */
function clampRange(input?: number | null): number {
  const n = Math.floor(Number(input));
  if (!Number.isFinite(n) || n < 1) return 30;
  return Math.min(365, n);
}

/** Opt-outs and opt-ins in the window, grouped by one key. */
async function eventsBy(since: Date, groupBy: string) {
  return MailPreferenceEventModel.aggregate<{
    _id: { key: string | null; enabled: boolean };
    count: number;
  }>([
    { $match: { created_at: { $gte: since } } },
    { $group: { _id: { key: groupBy, enabled: '$enabled' }, count: { $sum: 1 } } },
  ]);
}

/** How many addresses are currently opted out of each category. */
async function currentByCategory(): Promise<Map<string, number>> {
  const rows = await MailPreferenceModel.aggregate<{ _id: string; count: number }>([
    { $unwind: '$opted_out' },
    { $group: { _id: '$opted_out', count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [row._id, row.count]));
}

/** How many of one person's changes their details list. */
const HISTORY_LIMIT = 100;

type EventDoc = Pick<
  IMailPreferenceEvent,
  'email' | 'user_id' | 'category' | 'enabled' | 'source' | 'source_detail' | 'trigger' | 'reason' | 'reason_at' | 'ref' | 'wording' | 'wording_version' | 'created_at'
> & { _id: unknown };

/**
 * What each ref on this page is called: the campaign's or the template's name.
 * A message that was deleted since keeps its id, which still says it was one.
 */
async function refNames(refs: readonly (string | null | undefined)[]): Promise<Map<string, string>> {
  const parsed = [...new Set(refs)].map((ref) => [ref ?? '', parsePreferenceRef(ref)] as const);
  const ids = (kind: string) => parsed.flatMap(([, ref]) => (ref?.kind === kind ? [ref.id] : []));
  const campaigns = ids(REF_CAMPAIGN);
  if (campaigns.length === 0) return new Map();
  // Late, like every read from content into marketing: the campaign service reads the email stack.
  const { MarketingCampaignModel } = await import('@modules/crm/marketing/marketing.model');
  const rows = await MarketingCampaignModel.find({ campaign_id: { $in: campaigns } }).select('campaign_id name').lean();
  return new Map(rows.map((row) => [`${REF_CAMPAIGN}:${row.campaign_id}`, row.name]));
}

/** Event rows as the API returns them, each with its person and its message named. */
async function toLogs(docs: readonly EventDoc[]) {
  const [names, refs] = await Promise.all([
    namesFor(docs.map((doc) => (doc.user_id ? String(doc.user_id) : '')).filter(Boolean)),
    refNames(docs.map((doc) => doc.ref)),
  ]);
  return docs.map((doc) => {
    const ref = parsePreferenceRef(doc.ref);
    return {
      id: String(doc._id),
      email: doc.email,
      user_id: doc.user_id ? String(doc.user_id) : null,
      user_name: names.get(String(doc.user_id)) ?? '',
      category: doc.category,
      enabled: doc.enabled,
      source: doc.source,
      source_detail: doc.source_detail ?? '',
      trigger: doc.trigger ?? '',
      reason: doc.reason ?? '',
      reason_at: doc.reason_at?.toISOString() ?? null,
      wording: doc.wording ?? '',
      wording_version: doc.wording_version ?? '',
      ref_kind: ref?.kind ?? '',
      ref_id: ref?.id ?? '',
      ref_name: refs.get(doc.ref ?? '') ?? ref?.id ?? '',
      created_at: doc.created_at?.toISOString() ?? null,
    };
  });
}

/** The name behind each address on this page, so the table reads as people. */
async function namesFor(userIds: string[]): Promise<Map<string, string>> {
  if (userIds.length === 0) return new Map();
  const users = await UserModel.find({ _id: { $in: userIds } })
    .select('profile.first_name profile.last_name')
    .lean();
  return new Map(
    users.map((user: any) => [
      String(user._id),
      [user.profile?.first_name, user.profile?.last_name].filter(Boolean).join(' '),
    ])
  );
}

export const mailPreferenceAnalytics = {
  /**
   * The headline picture over a window.
   *
   * `people_opted_out_all` is counted separately from the per-category numbers
   * because it is a different kind of bad news: somebody who switched off one
   * category is still reachable, and somebody who switched off all of them is
   * gone.
   */
  async summary(rangeDays?: number | null) {
    const days = clampRange(rangeDays);
    const since = new Date(Date.now() - days * DAY_MS);
    const [byCategoryEvents, bySourceEvents, currentCounts, peopleOptedOut, peopleOptedOutAll] =
      await Promise.all([
        eventsBy(since, '$category'),
        eventsBy(since, '$source'),
        currentByCategory(),
        MailPreferenceModel.countDocuments({ 'opted_out.0': { $exists: true } }),
        MailPreferenceModel.countDocuments({ opted_out: { $all: OPTIONAL_MAIL_CATEGORIES } }),
      ]);

    const count = (rows: typeof byCategoryEvents, key: string, enabled: boolean) =>
      rows
        .filter((row) => row._id.key === key && row._id.enabled === enabled)
        .reduce((sum, row) => sum + row.count, 0);

    const by_category = MAIL_PREFERENCE_CATEGORIES.map((mailCategory) => ({
      category: mailCategory,
      opted_out_now: currentCounts.get(mailCategory) ?? 0,
      opt_outs: count(byCategoryEvents, mailCategory, false),
      opt_ins: count(byCategoryEvents, mailCategory, true),
    }));

    const sources = [...new Set(bySourceEvents.map((row) => row._id.key ?? 'SERVER'))];
    const by_source = sources
      .map((key) => ({
        key,
        count: count(bySourceEvents, key, false) + count(bySourceEvents, key, true),
      }))
      .sort((a, b) => b.count - a.count);

    return {
      range_days: days,
      people_opted_out: peopleOptedOut,
      people_opted_out_all: peopleOptedOutAll,
      opt_outs: by_category.reduce((sum, row) => sum + row.opt_outs, 0),
      opt_ins: by_category.reduce((sum, row) => sum + row.opt_ins, 0),
      by_category,
      by_source,
    };
  },

  /** Every change anyone has ever made, newest first. */
  async logsTable(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<EventDoc>(
      MailPreferenceEventModel,
      {},
      input,
      MAIL_PREFERENCE_LOG_CONFIG
    );
    return { rows: await toLogs(docs), total, page, page_size };
  },

  /**
   * One change in full: the row itself, what that person receives today, and
   * every other change they ever made. Null when the row is gone.
   */
  async logDetail(id: string) {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await MailPreferenceEventModel.findById(id).lean<EventDoc>();
    if (!doc) return null;
    const [preference, history] = await Promise.all([
      mailPreferenceService.forEmail(doc.email),
      MailPreferenceEventModel.find({ email: doc.email })
        .sort({ created_at: -1, _id: -1 })
        .limit(HISTORY_LIMIT)
        .lean<EventDoc[]>(),
    ]);
    const [log] = await toLogs([doc]);
    return { log, preference, history: await toLogs(history) };
  },
};
