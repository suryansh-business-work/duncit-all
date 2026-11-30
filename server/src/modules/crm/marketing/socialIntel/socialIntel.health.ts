import { SocialAccountModel } from '../social/social.model';
import { breakerState } from './socialIntel.service';
import { SocialIntelSnapshotModel, SocialIntelUsageModel, type SocialIntelUsageDoc } from './socialIntel.model';
import { loadSocialIntelSettings } from './socialIntel.settings';
import { INTEL_PROVIDER } from './socialIntel.types';

/**
 * Marketing › Social › Social Intelligence › Health: which connected account
 * reads profiles, whether its token and permissions allow Business Discovery,
 * and how reads have gone (requests, cache hits, errors by kind, success
 * rate, this hour's budget). Read from what Duncit already stores — the
 * daily account health check keeps the token's scopes — so opening the page
 * calls no network.
 */

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MAX_DAYS = 30;

/** The permissions Business Discovery needs, by the app the Instagram account was connected through. */
const REQUIRED_SCOPES: Record<string, string[]> = {
  FACEBOOK: ['instagram_basic', 'instagram_manage_insights'],
  INSTAGRAM: ['instagram_business_basic'],
};

interface AccountRow {
  _id: unknown;
  platform: string;
  provider: string;
  handle?: string;
  name?: string;
  status: string;
  health_ok?: boolean | null;
  health_message?: string;
  health_checked_at?: Date | null;
  token_expires_at?: Date | null;
  scopes?: string[];
}

const iso = (value: Date | null | undefined) => (value instanceof Date ? value.toISOString() : null);

function accountHealth(row: AccountRow, readerId: string | null) {
  const scopes = row.scopes ?? [];
  const required = row.platform === 'INSTAGRAM' ? (REQUIRED_SCOPES[row.provider] ?? []) : [];
  return {
    id: String(row._id),
    platform: row.platform,
    provider: row.provider,
    handle: row.handle ?? '',
    name: row.name ?? '',
    status: row.status,
    health_ok: row.health_ok ?? null,
    health_message: row.health_message ?? '',
    health_checked_at: iso(row.health_checked_at),
    token_expires_at: iso(row.token_expires_at),
    scopes,
    /** Empty while the daily check has not recorded any scopes yet — unknown, not "all granted". */
    missing_permissions: scopes.length === 0 ? [] : required.filter((scope) => !scopes.includes(scope)),
    scopes_known: scopes.length > 0,
    reads_profiles: readerId === String(row._id),
  };
}

type Errors = Record<string, number>;

function addErrors(into: Errors, from: unknown): void {
  for (const [code, count] of Object.entries((from ?? {}) as Errors)) into[code] = (into[code] ?? 0) + (Number(count) || 0);
}

const errorList = (errors: Errors) =>
  Object.entries(errors)
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count);

function usageByDay(rows: readonly SocialIntelUsageDoc[]) {
  const days = new Map<string, { day: string; requests: number; ok: number; not_readable: number; cache_hits: number; errors: Errors }>();
  for (const row of rows) {
    const day = row.hour.toISOString().slice(0, 10);
    const entry = days.get(day) ?? { day, requests: 0, ok: 0, not_readable: 0, cache_hits: 0, errors: {} };
    entry.requests += row.requests ?? 0;
    entry.ok += row.ok ?? 0;
    entry.not_readable += row.not_readable ?? 0;
    entry.cache_hits += row.cache_hits ?? 0;
    addErrors(entry.errors, row.errors);
    days.set(day, entry);
  }
  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export async function socialIntelHealth(daysWanted: number | null | undefined, now = new Date()) {
  const days = Math.min(Math.max(Math.trunc(daysWanted ?? 7), 1), MAX_DAYS);
  const since = new Date(now.getTime() - days * DAY_MS);
  const hour = new Date(Math.floor(now.getTime() / HOUR_MS) * HOUR_MS);
  const [reader, accounts, usage, snapshots, settings] = await Promise.all([
    SocialAccountModel.findOne({ platform: 'INSTAGRAM', status: 'CONNECTED' }).sort({ _id: 1 }).select('_id').lean<{ _id: unknown }>(),
    SocialAccountModel.find({ platform: { $in: ['INSTAGRAM', 'FACEBOOK'] } })
      .select('platform provider handle name status health_ok health_message health_checked_at token_expires_at scopes')
      .sort({ platform: 1, _id: 1 })
      .lean<AccountRow[]>(),
    SocialIntelUsageModel.find({ provider: INTEL_PROVIDER, hour: { $gte: since } }).lean<SocialIntelUsageDoc[]>(),
    SocialIntelSnapshotModel.countDocuments({}),
    loadSocialIntelSettings(now.getTime()),
  ]);
  const readerId = reader ? String(reader._id) : null;
  const byDay = usageByDay(usage);
  const totals = byDay.reduce(
    (sum, d) => ({ requests: sum.requests + d.requests, ok: sum.ok + d.ok, not_readable: sum.not_readable + d.not_readable, cache_hits: sum.cache_hits + d.cache_hits }),
    { requests: 0, ok: 0, not_readable: 0, cache_hits: 0 }
  );
  const errors: Errors = {};
  for (const d of byDay) addErrors(errors, d.errors);
  const breaker = breakerState(now.getTime());
  return {
    reader_account_id: readerId,
    accounts: accounts.map((row) => accountHealth(row, readerId)),
    days: byDay.map((d) => ({ ...d, errors: errorList(d.errors) })),
    ...totals,
    errors: errorList(errors),
    /** Meta answered (a profile, or "not a business account") without an API error. */
    success_rate_pct: totals.requests === 0 ? null : Math.round(((totals.ok + totals.not_readable) / totals.requests) * 1000) / 10,
    hourly_budget: settings.hourly_request_budget,
    used_this_hour: usage.filter((row) => row.hour.getTime() === hour.getTime()).reduce((sum, row) => sum + (row.requests ?? 0), 0),
    breaker_open: breaker.open,
    breaker_open_until: breaker.open_until,
    snapshots,
  };
}
