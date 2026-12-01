import type { Types } from 'mongoose';
import { getAppTimeZone } from '@utils/app-time';
import type { CampaignChannel, CampaignEventKind, CampaignPersonType } from './campaign.types';
import { CampaignEventModel, type CampaignEvent, type CampaignEventDoc, type EventSource } from './campaignEvent.model';
import type { VisitorFacts } from './campaignVisitor';

/** Whose row an event belongs to. */
export interface EventRecipient {
  _id: Types.ObjectId;
  person_type: CampaignPersonType;
  person_id: Types.ObjectId | null;
}

export interface EventInput {
  channel: CampaignChannel;
  campaign_id: string;
  recipient: EventRecipient | null;
  kind: CampaignEventKind;
  source: EventSource;
  at: Date;
  visitor?: VisitorFacts | null;
  platform?: string;
  link_index?: number | null;
  url?: string;
  machine?: boolean;
}

export async function recordEvent({ recipient, visitor, machine = false, ...event }: EventInput): Promise<void> {
  await CampaignEventModel.create({
    ...event,
    recipient_id: recipient?._id ?? null,
    person_type: recipient?.person_type ?? null,
    person_id: recipient?.person_id ?? null,
    device_type: visitor?.device_type ?? '',
    os: visitor?.os ?? '',
    browser: visitor?.browser ?? '',
    country: visitor?.country ?? '',
    region: visitor?.region ?? '',
    city: visitor?.city ?? '',
    machine,
  });
}

/** Everything one person did with a campaign, oldest first. What a mail server did is not theirs. */
export const eventsOf = (recipientId: Types.ObjectId): Promise<CampaignEventDoc[]> =>
  CampaignEventModel.find({ recipient_id: recipientId, machine: false }).sort({ at: 1 }).limit(500).lean<CampaignEventDoc[]>().exec();

export const toEvent = (event: CampaignEventDoc) => ({
  id: String(event._id),
  kind: event.kind,
  source: event.source,
  at: event.at.toISOString(),
  link_index: event.link_index,
  url: event.url,
  platform: event.platform,
  device_type: event.device_type,
  os: event.os,
  browser: event.browser,
  country: event.country,
  region: event.region,
  city: event.city,
  recipient_id: event.recipient_id ? String(event.recipient_id) : null,
});

export interface CountedLabel {
  label: string;
  count: number;
}

const people = (campaignId: string | readonly string[]) => ({ campaign_id: typeof campaignId === 'string' ? campaignId : { $in: [...campaignId] }, machine: false });

/** How many times each value of one field was seen, most first. */
async function breakdown(match: Record<string, unknown>, field: keyof CampaignEvent, limit = 10): Promise<CountedLabel[]> {
  const rows = await CampaignEventModel.aggregate<{ _id: string; count: number }>([
    { $match: { ...match, [field]: { $nin: ['', null] } } },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $limit: limit },
  ]);
  return rows.map((row) => ({ label: row._id, count: row.count }));
}

/** Where and on what a campaign was opened and clicked. */
export async function whereAndOnWhat(campaignId: string | readonly string[]) {
  const match = people(campaignId);
  const [devices, systems, browsers, countries, cities, platforms] = await Promise.all([
    breakdown(match, 'device_type'),
    breakdown(match, 'os'),
    breakdown(match, 'browser'),
    breakdown(match, 'country'),
    breakdown(match, 'city'),
    breakdown(match, 'platform'),
  ]);
  return { devices, systems, browsers, countries, cities, platforms };
}

export interface TimelinePoint {
  at: string;
  opened: number;
  clicked: number;
  delivered: number;
}

const sumOf = (kinds: readonly CampaignEventKind[]) => ({ $sum: { $cond: [{ $in: ['$kind', [...kinds]] }, 1, 0] } });

/** What happened over time, by hour or by day in the admin's zone. */
export async function timeline(match: Record<string, unknown>, unit: 'hour' | 'day'): Promise<TimelinePoint[]> {
  const format = unit === 'hour' ? '%Y-%m-%dT%H:00' : '%Y-%m-%d';
  const rows = await CampaignEventModel.aggregate<{ _id: string } & Omit<TimelinePoint, 'at'>>([
    { $match: { ...match, machine: false } },
    {
      $group: {
        _id: { $dateToString: { date: '$at', format, timezone: getAppTimeZone() } },
        opened: sumOf(['OPENED', 'VIEWED']),
        clicked: sumOf(['CLICKED']),
        delivered: sumOf(['DELIVERED']),
      },
    },
    { $sort: { _id: 1 } },
    { $limit: 2_000 },
  ]);
  return rows.map(({ _id, ...counts }) => ({ at: _id, ...counts }));
}

export interface HeatCell {
  /** 1 is Sunday. */
  weekday: number;
  hour: number;
  count: number;
}

/** When people open and click, by weekday and hour in the admin's zone. */
export async function heatmap(match: Record<string, unknown>): Promise<HeatCell[]> {
  const timezone = getAppTimeZone();
  const rows = await CampaignEventModel.aggregate<{ _id: { weekday: number; hour: number }; count: number }>([
    { $match: { ...match, machine: false, kind: { $in: ['OPENED', 'VIEWED', 'CLICKED'] } } },
    {
      $group: {
        _id: { weekday: { $dayOfWeek: { date: '$at', timezone } }, hour: { $hour: { date: '$at', timezone } } },
        count: { $sum: 1 },
      },
    },
    { $sort: { '_id.weekday': 1, '_id.hour': 1 } },
  ]);
  return rows.map((row) => ({ ...row._id, count: row.count }));
}

/** Each link's clicks, and the different people behind them. */
export async function clicksByLink(campaignId: string): Promise<Map<number, { clicks: number; people: number; last_at: Date }>> {
  const rows = await CampaignEventModel.aggregate<{ _id: number; clicks: number; people: number; last_at: Date }>([
    { $match: { ...people(campaignId), kind: 'CLICKED', link_index: { $ne: null } } },
    { $group: { _id: { link: '$link_index', who: { $ifNull: ['$recipient_id', '$_id'] } }, clicks: { $sum: 1 }, last_at: { $max: '$at' } } },
    { $group: { _id: '$_id.link', clicks: { $sum: '$clicks' }, people: { $sum: 1 }, last_at: { $max: '$last_at' } } },
  ]);
  return new Map(rows.map(({ _id, ...row }) => [_id, row]));
}
