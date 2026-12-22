import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { maskSensitiveText } from '@modules/ai/askDuncit/audit/askDuncit.redact';
import { PodModel } from '@modules/pods/pod/pod.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { EXCLUDED_ORDER_STATUSES } from '@modules/venues/partnerDashboard/partnerDashboard.service';
import { AppEventModel } from '@modules/platform/analytics/appEvent.model';
import { AppSessionModel } from '@modules/platform/analytics/appSession.model';
import { TelemetryLogModel } from '@modules/platform/telemetry/telemetry.model';
import { TicketModel } from '@modules/support/ticket/ticket.model';
import { StatusReportModel } from '@modules/platform/statusReport/statusReport.model';
import { UserContactActionModel } from '@modules/access/user/userContactAction.model';
import { EngagementPartnerModel, type IEngagementPartner } from './partnerEngagement.model';
import { engagementSettingsService, inactiveCutoff } from './partnerEngagement.settings';
import { iso, toPartnerRow } from './partnerEngagement.table';

/**
 * One partner's detail, read on demand, one query per drawer tab: pods, the
 * clickstream, logs and issues, and calls. Every read is capped; the drawer
 * shows the latest of each, the table holds the totals.
 */

const DAY_MS = 86_400_000;
const LIST_LIMIT = 50;
const TREND_DAYS = 30;
const POD_MONTHS = 12;
const TEXT_MAX = 300;

function notFound(): never {
  throw new GraphQLError('Partner not found. Refresh the list and try again.', { extensions: { code: 'NOT_FOUND' } });
}

export async function loadPartner(id: string): Promise<IEngagementPartner> {
  if (!Types.ObjectId.isValid(id)) notFound();
  const doc = await EngagementPartnerModel.findById(id).lean<IEngagementPartner>();
  return doc ?? notFound();
}

export async function engagementPartner(id: string, now: Date = new Date()) {
  const settings = await engagementSettingsService.pub();
  return toPartnerRow(await loadPartner(id), inactiveCutoff(settings.inactive_after_days, now));
}

/** Which pods are this partner's; null for a Partner Brand, which runs none. */
async function podScope(p: IEngagementPartner): Promise<Record<string, unknown> | null> {
  if (p.kind === 'VENUE') return { venue_id: p.ref_id };
  if (!p.user_id) return null;
  if (p.kind === 'HOST') return { pod_hosts_id: p.user_id };
  if (p.kind === 'CLUB_ADMIN') {
    const clubs = await ClubModel.find({ admin_user_ids: p.user_id }).select('_id').lean<{ _id: Types.ObjectId }[]>();
    return { club_id: { $in: clubs.map((c) => c._id) } };
  }
  return null;
}

const monthKey = (d: Date) => d.toISOString().slice(0, 7);

/** Months from `POD_MONTHS - 1` ago to this one, oldest first, zero-filled. */
export function fillMonths(rows: { _id: string; total: number; conducted: number }[], now: Date) {
  const byMonth = new Map(rows.map((r) => [r._id, r]));
  return Array.from({ length: POD_MONTHS }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (POD_MONTHS - 1 - i), 1));
    const row = byMonth.get(monthKey(d));
    return { month: monthKey(d), total: row?.total ?? 0, conducted: row?.conducted ?? 0 };
  });
}

/** The partner's pods: the latest 50 and a 12-month trend. A brand gets its best-selling products instead. */
export async function engagementPartnerPods(id: string, now: Date = new Date()) {
  const partner = await loadPartner(id);
  const scope = await podScope(partner);
  const products = partner.kind === 'BRAND' ? await topProducts(partner.ref_id) : [];
  if (!scope) return { pods: [], months: fillMonths([], now), products };
  const match = { ...scope, deleted_at: null, is_test: { $ne: true } };
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (POD_MONTHS - 1), 1));
  const [pods, months] = await Promise.all([
    PodModel.find(match)
      .sort({ pod_date_time: -1 })
      .limit(LIST_LIMIT)
      .select('pod_title pod_date_time completed_at pod_attendees')
      .lean<{ _id: Types.ObjectId; pod_title: string; pod_date_time: Date; completed_at: Date | null; pod_attendees?: unknown[] }[]>(),
    PodModel.aggregate<{ _id: string; total: number; conducted: number }>([
      { $match: { ...match, pod_date_time: { $gte: since } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$pod_date_time' } },
          total: { $sum: 1 },
          conducted: { $sum: { $cond: [{ $ne: [{ $ifNull: ['$completed_at', null] }, null] }, 1, 0] } },
        },
      },
    ]),
  ]);
  return {
    pods: pods.map((pod) => ({
      id: String(pod._id),
      title: pod.pod_title,
      starts_at: iso(pod.pod_date_time),
      completed_at: iso(pod.completed_at),
      attendees: pod.pod_attendees?.length ?? 0,
    })),
    months: fillMonths(months, now),
    products,
  };
}

async function topProducts(brandId: Types.ObjectId) {
  const mine = { 'line_items.brand_id': brandId };
  const rows = await ProductOrderModel.aggregate<{ _id: Types.ObjectId; name: string; units: number; gross: number }>([
    { $match: { ...mine, fulfilment_status: { $nin: EXCLUDED_ORDER_STATUSES } } },
    { $unwind: '$line_items' },
    { $match: mine },
    { $group: { _id: '$line_items.product_id', name: { $first: '$line_items.name' }, units: { $sum: '$line_items.qty' }, gross: { $sum: '$line_items.gross' } } },
    { $sort: { units: -1 } },
    { $limit: 10 },
  ]);
  return rows.map((r) => ({ id: String(r._id), name: r.name, units: r.units, revenue: Math.round(r.gross * 100) / 100 }));
}

/** Every day of the last 30, oldest first, zero-filled. */
export function fillDays(rows: { _id: string; events: number }[], now: Date) {
  const byDay = new Map(rows.map((r) => [r._id, r.events]));
  return Array.from({ length: TREND_DAYS }, (_, i) => {
    const day = new Date(now.getTime() - (TREND_DAYS - 1 - i) * DAY_MS).toISOString().slice(0, 10);
    return { date: day, events: byDay.get(day) ?? 0 };
  });
}

/** The clickstream: latest events and sessions, events per day and the most-used screens, over 30 days. */
export async function engagementPartnerActivity(id: string, now: Date = new Date()) {
  const partner = await loadPartner(id);
  if (!partner.user_id) return { events: [], sessions: [], days: fillDays([], now), top_screens: [] };
  const user = partner.user_id;
  const since = new Date(now.getTime() - TREND_DAYS * DAY_MS);
  const recent = { user_id: user, occurred_at: { $gte: since } };
  const [events, sessions, days, screens] = await Promise.all([
    AppEventModel.find({ user_id: user })
      .sort({ occurred_at: -1 })
      .limit(LIST_LIMIT)
      .select('event_type event_name screen_name path platform occurred_at')
      .lean<{ _id: Types.ObjectId; event_type: string; event_name?: string; screen_name?: string; path?: string; platform?: string; occurred_at: Date }[]>(),
    AppSessionModel.find({ user_id: user })
      .sort({ started_at: -1 })
      .limit(20)
      .select('started_at ended_at events clicks error_count platform')
      .lean<{ _id: Types.ObjectId; started_at: Date; ended_at?: Date; events?: number; clicks?: number; error_count?: number; platform?: string }[]>(),
    AppEventModel.aggregate<{ _id: string; events: number }>([
      { $match: recent },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$occurred_at' } }, events: { $sum: 1 } } },
    ]),
    AppEventModel.aggregate<{ _id: string; views: number }>([
      { $match: { ...recent, screen_name: { $nin: [null, ''] } } },
      { $group: { _id: '$screen_name', views: { $sum: 1 } } },
      { $sort: { views: -1 } },
      { $limit: 10 },
    ]),
  ]);
  return {
    events: events.map((e) => ({
      id: String(e._id),
      type: e.event_type,
      name: e.event_name ?? '',
      screen: e.screen_name ?? e.path ?? '',
      platform: e.platform ?? '',
      at: iso(e.occurred_at),
    })),
    sessions: sessions.map((s) => ({
      id: String(s._id),
      started_at: iso(s.started_at),
      ended_at: iso(s.ended_at),
      events: s.events ?? 0,
      clicks: s.clicks ?? 0,
      errors: s.error_count ?? 0,
      platform: s.platform ?? '',
    })),
    days: fillDays(days, now),
    top_screens: screens.map((s) => ({ screen: s._id, views: s.views })),
  };
}

const masked = (text: unknown) => maskSensitiveText(typeof text === 'string' ? text : '', TEXT_MAX);

/** Logs and issues: the app errors and warnings they hit, support tickets and problem reports. */
export async function engagementPartnerIssues(id: string) {
  const partner = await loadPartner(id);
  if (!partner.user_id) return { logs: [], tickets: [], reports: [] };
  const user = partner.user_id;
  const [logs, tickets, reports] = await Promise.all([
    TelemetryLogModel.find({ user_id: String(user), level: { $in: ['error', 'warn'] } })
      .sort({ created_at: -1 })
      .limit(LIST_LIMIT)
      .select('level page component platform error.message created_at')
      .lean<{ _id: Types.ObjectId; level: string; page: string; component: string; platform: string; error?: { message?: string }; created_at: Date }[]>(),
    TicketModel.find({ user_id: user })
      .sort({ created_at: -1 })
      .limit(LIST_LIMIT)
      .select('subject status priority category created_at last_message_at')
      .lean<{ _id: Types.ObjectId; subject: string; status: string; priority?: string; category?: string; created_at: Date; last_message_at?: Date }[]>(),
    StatusReportModel.find({ user_id: String(user) })
      .sort({ created_at: -1 })
      .limit(LIST_LIMIT)
      .select('impact status message page_url created_at')
      .lean<{ _id: Types.ObjectId; impact: string; status: string; message: string; page_url?: string; created_at: Date }[]>(),
  ]);
  return {
    logs: logs.map((l) => ({
      id: String(l._id),
      level: l.level,
      page: l.page,
      component: l.component,
      platform: l.platform,
      message: masked(l.error?.message),
      at: iso(l.created_at),
    })),
    tickets: tickets.map((t) => ({
      id: String(t._id),
      subject: masked(t.subject),
      status: t.status,
      priority: t.priority ?? '',
      category: t.category ?? '',
      created_at: iso(t.created_at),
      last_message_at: iso(t.last_message_at),
    })),
    reports: reports.map((r) => ({
      id: String(r._id),
      impact: r.impact,
      status: r.status,
      message: masked(r.message),
      page_url: r.page_url ?? '',
      created_at: iso(r.created_at),
    })),
  };
}

/** Every call and email logged with this partner, newest first. */
export async function engagementPartnerCalls(id: string) {
  const partner = await loadPartner(id);
  if (!partner.user_id) return [];
  const rows = await UserContactActionModel.find({ user_id: partner.user_id })
    .sort({ created_at: -1 })
    .limit(LIST_LIMIT)
    .populate('created_by', 'profile.first_name profile.last_name')
    .lean<
      {
        _id: Types.ObjectId;
        type: string;
        status: string;
        target: string;
        notes: string;
        duration_seconds: number;
        recording_url: string;
        created_at: Date;
        created_by?: { profile?: { first_name?: string; last_name?: string } } | null;
      }[]
    >();
  return rows.map((r) => ({
    id: String(r._id),
    type: r.type,
    status: r.status,
    target: r.target,
    notes: r.notes,
    duration_seconds: r.duration_seconds ?? 0,
    recording_url: r.recording_url ?? '',
    created_at: iso(r.created_at),
    by: [r.created_by?.profile?.first_name, r.created_by?.profile?.last_name].filter(Boolean).join(' '),
  }));
}
