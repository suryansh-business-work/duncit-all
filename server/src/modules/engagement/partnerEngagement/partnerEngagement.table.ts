import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { EngagementPartnerModel, ENGAGEMENT_PARTNER_KINDS, type IEngagementPartner } from './partnerEngagement.model';
import { engagementSettingsService, inactiveCutoff } from './partnerEngagement.settings';

const num = { type: 'number' } as const;
const date = { type: 'date' } as const;

const NUMBER_FIELDS = [
  'pods_total',
  'pods_conducted',
  'pods_upcoming',
  'pods_last_30d',
  'clubs_count',
  'units_sold',
  'orders_count',
  'revenue',
  'events_30d',
  'sessions_30d',
  'errors_30d',
  'open_tickets',
  'tickets_total',
  'reports_total',
  'calls_count',
] as const;

export const DATE_FIELDS = [
  'onboarded_at',
  'last_pod_at',
  'next_pod_at',
  'last_sale_at',
  'last_seen_at',
  'last_event_at',
  'last_contacted_at',
  'last_activity_at',
] as const;

const same = (fields: readonly string[]) => Object.fromEntries(fields.map((f) => [f, f]));

/** engagementPartnersTable — DUNCIT TABLE CONTRACT v1. Every number on the row filters and sorts. */
export const ENGAGEMENT_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['name', 'ref_no', 'phone', 'email', 'city'],
  sortFields: { ...same(['name', 'kind', 'city', ...NUMBER_FIELDS, ...DATE_FIELDS]) },
  filterFields: {
    kind: { type: 'enum' },
    name: { type: 'string' },
    city: { type: 'string' },
    phone: { type: 'string' },
    email: { type: 'string' },
    is_active: { type: 'boolean' },
    platforms: { type: 'enum' },
    ...Object.fromEntries(NUMBER_FIELDS.map((f) => [f, num])),
    ...Object.fromEntries(DATE_FIELDS.map((f) => [f, date])),
  },
  defaultSort: { last_activity_at: -1, name: 1 },
};

/** Not active since the cutoff: no activity at all, or none after it. */
export const inactiveFilter = (cutoff: Date) => ({ $or: [{ last_activity_at: null }, { last_activity_at: { $lt: cutoff } }] });

export interface EngagementTableArgs {
  query?: TableQueryInput | null;
  /** Only partners with no activity within the Settings window. */
  inactive_only?: boolean | null;
}

/** A stored date as the API sends it: ISO text, or null. */
export const iso = (value: Date | null | undefined): string | null => (value ? new Date(value).toISOString() : null);

/** A row as the API sends it, with `inactive` worked out against the live setting. */
export function toPartnerRow(doc: IEngagementPartner, cutoff: Date) {
  const plain = typeof (doc as { toObject?: unknown }).toObject === 'function' ? doc.toObject() : doc;
  const last = plain.last_activity_at as Date | null;
  return {
    ...plain,
    id: String(plain._id),
    ref_id: String(plain.ref_id),
    user_id: plain.user_id ? String(plain.user_id) : null,
    ...Object.fromEntries([...DATE_FIELDS, 'refreshed_at'].map((f) => [f, iso(plain[f] as Date | null)])),
    inactive: !last || last < cutoff,
  };
}

export async function engagementPartnersTable(args: EngagementTableArgs, now: Date = new Date()) {
  const settings = await engagementSettingsService.pub();
  const cutoff = inactiveCutoff(settings.inactive_after_days, now);
  const base = args.inactive_only ? inactiveFilter(cutoff) : {};
  const page = await runTableQuery<IEngagementPartner>(EngagementPartnerModel, base, args.query, ENGAGEMENT_TABLE_CONFIG);
  return {
    rows: page.docs.map((doc) => toPartnerRow(doc, cutoff)),
    total: page.total,
    page: page.page,
    page_size: page.page_size,
  };
}

interface KindStats {
  _id: string;
  partners: number;
  inactive: number;
  pods_total: number;
  pods_conducted: number;
  pods_last_30d: number;
  units_sold: number;
  revenue: number;
  open_tickets: number;
  never_contacted: number;
}

const STAT_FIELDS = ['partners', 'inactive', 'pods_total', 'pods_conducted', 'pods_last_30d', 'units_sold', 'revenue', 'open_tickets', 'never_contacted'] as const;

const emptyStats = (kind: string) => ({ kind, ...Object.fromEntries(STAT_FIELDS.map((f) => [f, 0])) }) as Omit<KindStats, '_id'> & { kind: string };

/** The dashboard: per kind and in total, how many partners, how many gone quiet, and what they did. */
export async function engagementDashboard(now: Date = new Date()) {
  const settings = await engagementSettingsService.pub();
  const cutoff = inactiveCutoff(settings.inactive_after_days, now);
  const quiet = { $or: [{ $eq: [{ $ifNull: ['$last_activity_at', null] }, null] }, { $lt: ['$last_activity_at', cutoff] }] };
  const rows = await EngagementPartnerModel.aggregate<KindStats>([
    {
      $group: {
        _id: '$kind',
        partners: { $sum: 1 },
        inactive: { $sum: { $cond: [quiet, 1, 0] } },
        pods_total: { $sum: '$pods_total' },
        pods_conducted: { $sum: '$pods_conducted' },
        pods_last_30d: { $sum: '$pods_last_30d' },
        units_sold: { $sum: '$units_sold' },
        revenue: { $sum: '$revenue' },
        open_tickets: { $sum: '$open_tickets' },
        never_contacted: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$last_contacted_at', null] }, null] }, 1, 0] } },
      },
    },
  ]);
  const found = new Map(rows.map(({ _id, ...rest }) => [_id, { kind: _id, ...rest }]));
  const kinds = ENGAGEMENT_PARTNER_KINDS.map((kind) => found.get(kind) ?? emptyStats(kind));
  const total = emptyStats('ALL') as Record<string, number | string>;
  for (const kind of kinds) for (const f of STAT_FIELDS) total[f] = (total[f] as number) + kind[f];
  const last = await EngagementPartnerModel.findOne().sort({ refreshed_at: -1 }).select('refreshed_at').lean<{ refreshed_at?: Date }>();
  return {
    kinds,
    total,
    inactive_after_days: settings.inactive_after_days,
    refreshed_at: last?.refreshed_at?.toISOString() ?? null,
  };
}
