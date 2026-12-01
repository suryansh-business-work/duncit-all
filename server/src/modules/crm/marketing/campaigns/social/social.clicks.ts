import { Types, type PipelineStage } from 'mongoose';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { getAppTimeZone } from '@utils/app-time';
import { ShortLinkClickModel, type JourneyStep } from '../../shortLinkClick.model';
import type { CountedLabel, HeatCell, TimelinePoint } from '../campaignEvent.service';
import { DAY_MS } from '../campaign.types';
import { askInChunks } from '../reach/reach.types';

/**
 * What a campaign's links brought: who followed them, and what they went on to
 * do. All of its links are read at once. Payments are the ones the payment
 * pipeline credited to a click; a booking is an account that followed a link,
 * then joined a pod inside the attribution window.
 */

export interface LinkCounts {
  clicks: number;
  people: number;
  signups: number;
  pod_views: number;
  checkouts: number;
  bookings: number;
  payments: number;
  revenue: number;
  last_at: Date | null;
}

export interface LinkTotals {
  byLink: ReadonlyMap<string, LinkCounts>;
  clicks: number;
  people: number;
  conversions: number;
  revenue: number;
}

/** Somebody behind a click: their address's hash, or the click alone when they asked not to be told apart. */
const WHO = { $cond: [{ $gt: ['$ip_hash', ''] }, '$ip_hash', '$click_id'] };

const reached = (step: JourneyStep) => ({ $cond: [{ $in: [step, { $ifNull: ['$journey.step', []] }] }, 1, 0] });

/** Clicks by people on these links: what a crawler fetched is nobody's. */
const byPeople = (linkIds: readonly string[]): PipelineStage => ({
  $match: { short_link_id: { $in: linkIds.map((id) => new Types.ObjectId(id)) }, device_type: { $ne: 'BOT' } },
});

const ADDED = ['clicks', 'signups', 'pod_views', 'checkouts', 'payments', 'revenue'] as const;
const addedUp = Object.fromEntries(ADDED.map((field) => [field, { $sum: `$${field}` }]));

const LINKS: PipelineStage.FacetPipelineStage[] = [
  { $group: { _id: { link: '$link', who: '$who' }, ...addedUp, last_at: { $max: '$clicked_at' } } },
  { $group: { _id: '$_id.link', people: { $sum: 1 }, ...addedUp, last_at: { $max: '$last_at' } } },
];
const PEOPLE: PipelineStage.FacetPipelineStage[] = [{ $group: { _id: '$who' } }, { $count: 'count' }];
const ACCOUNTS: PipelineStage.FacetPipelineStage[] = [
  { $match: { user_id: { $ne: null } } },
  { $group: { _id: { link: '$link', user: '$user_id' }, at: { $min: '$clicked_at' } } },
];
const PAID: PipelineStage.FacetPipelineStage[] = [{ $unwind: '$conversions' }, { $group: { _id: '$conversions.payment_id' } }];

interface AccountClick {
  _id: { link: Types.ObjectId; user: Types.ObjectId };
  at: Date;
}

type LinkRow = Omit<LinkCounts, 'bookings'> & { _id: Types.ObjectId };

interface Facets {
  links: LinkRow[];
  people: { count: number }[];
  accounts: AccountClick[];
  paid: { _id: Types.ObjectId }[];
}

const read = (linkIds: readonly string[]) =>
  ShortLinkClickModel.aggregate<Facets>([
    byPeople(linkIds),
    {
      $project: {
        link: '$short_link_id',
        who: WHO,
        user_id: 1,
        clicked_at: 1,
        conversions: { $ifNull: ['$conversions', []] },
        clicks: { $literal: 1 },
        signups: reached('SIGNED_UP'),
        pod_views: reached('VIEWED_POD'),
        checkouts: reached('CHECKOUT_STARTED'),
        payments: { $size: { $ifNull: ['$conversions', []] } },
        revenue: { $sum: '$conversions.amount' },
      },
    },
    { $facet: { links: LINKS, people: PEOPLE, accounts: ACCOUNTS, paid: PAID } },
  ]);

interface Member {
  _id: Types.ObjectId;
  user_id: Types.ObjectId;
  joined_at: Date;
}

interface Bookings {
  byLink: ReadonlyMap<string, number>;
  total: number;
}

async function membersAfter(clicks: readonly AccountClick[]): Promise<Map<string, Member[]>> {
  const since = new Date(Math.min(...clicks.map((click) => click.at.getTime())));
  const users = [...new Set(clicks.map((click) => click._id.user.toHexString()))];
  const members = await askInChunks(users, (chunk) =>
    PodMemberModel.find({ user_id: { $in: chunk }, joined_at: { $gte: since }, status: { $ne: 'BACKED_OUT' } })
      .select('user_id joined_at')
      .lean<Member[]>()
  );
  const byUser = new Map<string, Member[]>();
  for (const member of members) byUser.set(String(member.user_id), [...(byUser.get(String(member.user_id)) ?? []), member]);
  return byUser;
}

/** Pods joined after a link was followed. Two links that led to one booking each say so; together they are one. */
async function bookingsOf(clicks: readonly AccountClick[], days: number): Promise<Bookings> {
  if (clicks.length === 0) return { byLink: new Map(), total: 0 };
  const members = await membersAfter(clicks);
  const byLink = new Map<string, number>();
  const all = new Set<string>();
  for (const { _id, at } of clicks) {
    const until = at.getTime() + days * DAY_MS;
    const joined = (members.get(String(_id.user)) ?? []).filter((member) => member.joined_at >= at && member.joined_at.getTime() <= until);
    byLink.set(String(_id.link), (byLink.get(String(_id.link)) ?? 0) + joined.length);
    for (const member of joined) all.add(String(member._id));
  }
  return { byLink, total: all.size };
}

/** A pod's payment is its booking, already counted. */
const otherPayments = (paid: Facets['paid']): Promise<number> =>
  paid.length > 0 ? PaymentModel.countDocuments({ _id: { $in: paid.map((one) => one._id) }, target_type: { $ne: 'POD' } }) : Promise.resolve(0);

const money = (amount: number): number => Math.round(amount * 100) / 100;

const NOTHING: LinkTotals = { byLink: new Map(), clicks: 0, people: 0, conversions: 0, revenue: 0 };

/** Everything a campaign's links brought, in one read however many there are. */
export async function linkTotals(linkIds: readonly string[], attributionDays: number): Promise<LinkTotals> {
  if (linkIds.length === 0) return NOTHING;
  const [{ links, people, accounts, paid }] = await read(linkIds);
  const [bookings, others] = await Promise.all([bookingsOf(accounts, attributionDays), otherPayments(paid)]);
  const sum = (field: (typeof ADDED)[number]): number => links.reduce((total, link) => total + link[field], 0);
  const byLink = links.map(({ _id, ...counts }): [string, LinkCounts] => [
    String(_id),
    { ...counts, revenue: money(counts.revenue), bookings: bookings.byLink.get(String(_id)) ?? 0 },
  ]);
  return {
    byLink: new Map(byLink),
    clicks: sum('clicks'),
    people: people[0]?.count ?? 0,
    conversions: sum('signups') + bookings.total + others,
    revenue: money(sum('revenue')),
  };
}

const at = (format: string) => ({ $dateToString: { date: '$clicked_at', format, timezone: getAppTimeZone() } });

export interface DayClicks {
  clicks: number;
  visitors: number;
}

/** How often its links were followed each day, and by how many people, in the admin's zone. */
export async function clicksByDay(linkIds: readonly string[]): Promise<Map<string, DayClicks>> {
  if (linkIds.length === 0) return new Map();
  const rows = await ShortLinkClickModel.aggregate<DayClicks & { _id: string }>([
    byPeople(linkIds),
    { $group: { _id: { day: at('%Y-%m-%d'), who: WHO }, clicks: { $sum: 1 } } },
    { $group: { _id: '$_id.day', clicks: { $sum: '$clicks' }, visitors: { $sum: 1 } } },
  ]);
  return new Map(rows.map(({ _id, ...counts }) => [_id, counts]));
}

export interface ClickStory {
  timeline: TimelinePoint[];
  heatmap: HeatCell[];
  where: Record<'devices' | 'systems' | 'browsers' | 'countries' | 'cities' | 'platforms', CountedLabel[]>;
}

const most = (field: string): PipelineStage.FacetPipelineStage[] => [
  { $match: { [field]: { $nin: ['', null] } } },
  { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  { $sort: { count: -1, _id: 1 } },
  { $limit: 10 },
  { $project: { _id: 0, label: '$_id', count: 1 } },
];

/** When, where and on what a campaign's links were followed: a post has no opens of its own to tell it by. */
export async function clickStory(linkIds: readonly string[], unit: 'hour' | 'day'): Promise<ClickStory> {
  const timezone = getAppTimeZone();
  const [story] = await ShortLinkClickModel.aggregate<Omit<ClickStory, 'where'> & ClickStory['where']>([
    byPeople(linkIds),
    {
      $facet: {
        timeline: [
          { $group: { _id: at(unit === 'hour' ? '%Y-%m-%dT%H:00' : '%Y-%m-%d'), clicked: { $sum: 1 } } },
          { $sort: { _id: 1 } },
          { $limit: 2_000 },
          { $project: { _id: 0, at: '$_id', clicked: 1, opened: { $literal: 0 }, delivered: { $literal: 0 } } },
        ],
        heatmap: [
          { $group: { _id: { weekday: { $dayOfWeek: { date: '$clicked_at', timezone } }, hour: { $hour: { date: '$clicked_at', timezone } } }, count: { $sum: 1 } } },
          { $sort: { '_id.weekday': 1, '_id.hour': 1 } },
          { $project: { _id: 0, weekday: '$_id.weekday', hour: '$_id.hour', count: 1 } },
        ],
        devices: most('device_type'),
        systems: most('os'),
        browsers: most('browser'),
        countries: most('country'),
        cities: most('city'),
        platforms: most('platform'),
      },
    },
  ]);
  const { timeline, heatmap, ...where } = story;
  return { timeline, heatmap, where };
}
