import { Types } from 'mongoose';
import { ClubModel } from '@modules/clubs/club/club.model';
import { WaCommunicationModel } from '@modules/platform/whatsapp/waCommunication.model';
import { ClubWaDestinationStateModel, ClubWaEventModel, ClubWaGlobalModel, ClubWaSettingsModel } from './clubWa.model';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Statuses that mean the message left Duncit. */
const DELIVERED = ['SENT', 'DELIVERED', 'READ'];

type Count = { _id: { club: Types.ObjectId | null; status: string }; n: number };

/** One count per club and status, from one aggregation (never a query per club). */
const tally = (rows: readonly Count[]) => {
  const byClub = new Map<string, Record<string, number>>();
  for (const { _id, n } of rows) {
    const key = String(_id.club);
    const entry = byClub.get(key) ?? {};
    entry[_id.status] = (entry[_id.status] ?? 0) + n;
    byClub.set(key, entry);
  }
  return byClub;
};

const sum = (counts: Record<string, number> | undefined, statuses: readonly string[]) => statuses.reduce((total, status) => total + (counts?.[status] ?? 0), 0);

/**
 * Every club's WhatsApp automation at a glance, for the Agents console: the
 * platform stop, how many clubs run and how many are paused, the groups they
 * post to, what waits and what failed, and the last day's messages, per club
 * and in total. Read-only; changing a club stays in its own WhatsApp tab.
 */
export async function clubWaOverview(now = new Date()) {
  const since = new Date(now.getTime() - DAY_MS);
  const [settings, global, events, messages, lastSent] = await Promise.all([
    ClubWaSettingsModel.find({}).select('club_id enabled paused destinations').lean(),
    ClubWaGlobalModel.findOne({ key: 'GLOBAL' }).lean(),
    ClubWaEventModel.aggregate<Count>([
      { $match: { status: { $in: ['PENDING', 'FAILED', 'SUPPRESSED'] } } },
      { $group: { _id: { club: '$club_id', status: '$status' }, n: { $sum: 1 } } },
    ]),
    WaCommunicationModel.aggregate<Count>([
      { $match: { club_id: { $ne: null }, created_at: { $gte: since } } },
      { $group: { _id: { club: '$club_id', status: '$status' }, n: { $sum: 1 } } },
    ]),
    ClubWaDestinationStateModel.aggregate<{ _id: Types.ObjectId; at: Date | null }>([{ $group: { _id: '$club_id', at: { $max: '$last_sent_at' } } }]),
  ]);
  const clubs = await ClubModel.find({ _id: { $in: settings.map((row) => row.club_id) } })
    .select('club_id club_name')
    .lean<{ _id: Types.ObjectId; club_id: string; club_name: string }[]>();
  const nameOf = new Map(clubs.map((club) => [String(club._id), club]));
  const eventCounts = tally(events);
  const messageCounts = tally(messages);
  const lastOf = new Map(lastSent.map((row) => [String(row._id), row.at]));

  const rows = settings.map((row) => {
    const key = String(row.club_id);
    const club = nameOf.get(key);
    return {
      club_id: key,
      club_slug: club?.club_id ?? '',
      club_name: club?.club_name ?? '',
      enabled: row.enabled ?? false,
      paused: row.paused ?? false,
      groups: (row.destinations ?? []).filter((destination) => destination.enabled).length,
      pending: sum(eventCounts.get(key), ['PENDING']),
      failed: sum(eventCounts.get(key), ['FAILED']),
      suppressed: sum(eventCounts.get(key), ['SUPPRESSED']),
      sent_24h: sum(messageCounts.get(key), DELIVERED),
      failed_24h: sum(messageCounts.get(key), ['FAILED']),
      last_sent_at: lastOf.get(key)?.toISOString() ?? null,
    };
  });
  const total = (pick: (row: (typeof rows)[number]) => number) => rows.reduce((acc, row) => acc + pick(row), 0);
  return {
    global_paused: global?.paused ?? false,
    global_reason: global?.reason ?? '',
    clubs_enabled: rows.filter((row) => row.enabled).length,
    clubs_paused: rows.filter((row) => row.enabled && row.paused).length,
    groups: total((row) => row.groups),
    pending: total((row) => row.pending),
    failed: total((row) => row.failed),
    suppressed: total((row) => row.suppressed),
    sent_24h: total((row) => row.sent_24h),
    failed_24h: total((row) => row.failed_24h),
    rows: rows.sort((a, b) => b.failed - a.failed || b.pending - a.pending || a.club_name.localeCompare(b.club_name)),
  };
}
