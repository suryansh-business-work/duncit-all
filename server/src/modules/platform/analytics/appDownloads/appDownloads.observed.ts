import type { PipelineStage } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { AppSessionModel } from '../appSession.model';
import { dayKeyExpr } from '../entity/window';
import { AppInstallModel } from './appInstall.model';
import type { DownloadPlatform } from './appDownloads.coverage';
import { instantsOf, type DayRange } from './appDownloads.days';

/**
 * What Duncit observes itself, cut on the admin's days — kept apart from the
 * stores' numbers and never added to them:
 *
 * first opens — installs (device ids) seen opening the iOS or Android app for
 *   the first time (app_installs). Needs analytics consent; not a download.
 * registrations — accounts created; per platform, accounts that have used
 *   that app (User.activity.platforms) — not where they signed up.
 * phone verified — those registrations whose phone number is verified now.
 * active users / installations — signed-in members / device ids with an app
 *   session on iOS or Android.
 */

export interface ObservedFigures {
  first_opens: number;
  first_opens_android: number;
  first_opens_ios: number;
  registrations: number;
  registrations_android: number;
  registrations_ios: number;
  /** Registrations by accounts that have used either app, each counted once. */
  registrations_app: number;
  phone_verified: number;
  /** Null for lifetime, where "active" means nothing. */
  active_users: number | null;
  active_users_android: number | null;
  active_users_ios: number | null;
  active_installations: number | null;
  active_installations_android: number | null;
  active_installations_ios: number | null;
}

const SESSION_PLATFORM: Record<DownloadPlatform, string> = { ANDROID: 'android', IOS: 'ios' };

export const emptyObserved = (lifetime = false): ObservedFigures => {
  const active = lifetime ? null : 0;
  return {
    first_opens: 0,
    first_opens_android: 0,
    first_opens_ios: 0,
    registrations: 0,
    registrations_android: 0,
    registrations_ios: 0,
    registrations_app: 0,
    phone_verified: 0,
    active_users: active,
    active_users_android: active,
    active_users_ios: active,
    active_installations: active,
    active_installations_android: active,
    active_installations_ios: active,
  };
};

const ALL = 'ALL';
/** A $group key: the day of `field` when splitting by day, else one bucket for the whole range. */
const dayKey = (field: string, zone: string, perDay: boolean) => (perDay ? dayKeyExpr(field, zone) : ALL);
const usedApp = (platform: DownloadPlatform) => ({
  $cond: [{ $in: [platform, { $ifNull: ['$activity.platforms', []] }] }, 1, 0],
});

interface Bounds {
  start: Date;
  end: Date;
}

async function installsBy(bounds: Bounds | null, zone: string, perDay: boolean) {
  const match: PipelineStage[] = bounds ? [{ $match: { first_seen_at: { $gte: bounds.start, $lt: bounds.end } } }] : [];
  return AppInstallModel.aggregate<{ _id: { d: string; p: string }; n: number }>([
    ...match,
    { $group: { _id: { d: dayKey('first_seen_at', zone, perDay), p: '$platform' }, n: { $sum: 1 } } },
  ]);
}

async function registrationsBy(bounds: Bounds | null, zone: string, perDay: boolean) {
  const match: PipelineStage[] = bounds ? [{ $match: { 'metadata.created_at': { $gte: bounds.start, $lt: bounds.end } } }] : [];
  return UserModel.aggregate<{ _id: string; n: number; android: number; ios: number; app: number; verified: number }>([
    ...match,
    {
      $group: {
        _id: dayKey('metadata.created_at', zone, perDay),
        n: { $sum: 1 },
        android: { $sum: usedApp('ANDROID') },
        ios: { $sum: usedApp('IOS') },
        app: { $sum: { $max: [usedApp('ANDROID'), usedApp('IOS')] } },
        verified: { $sum: { $cond: [{ $eq: ['$auth.phone.is_verified', true] }, 1, 0] } },
      },
    },
  ]);
}

interface ActiveRow {
  _id: { d: string; p: string | null };
  users: number;
  devices: number;
}

/** Distinct members and devices per day (or range) and platform, plus across both platforms (p: null). */
async function activeBy(bounds: Bounds, zone: string, perDay: boolean): Promise<ActiveRow[]> {
  const d = dayKey('started_at', zone, perDay);
  const distinct = (by: object) => [
    { $group: { _id: { ...by, u: '$user_id', v: '$device_id' } } },
    {
      $group: {
        _id: { d: '$_id.d', p: by && 'p' in by ? '$_id.p' : null },
        users: { $addToSet: '$_id.u' },
        devices: { $addToSet: '$_id.v' },
      },
    },
    { $project: { users: { $size: { $setDifference: ['$users', [null]] } }, devices: { $size: '$devices' } } },
  ];
  const [facets] = await AppSessionModel.aggregate<{ split: ActiveRow[]; both: ActiveRow[] }>([
    { $match: { started_at: { $gte: bounds.start, $lt: bounds.end }, platform: { $in: Object.values(SESSION_PLATFORM) } } },
    { $facet: { split: distinct({ d, p: '$platform' }), both: distinct({ d }) } },
  ]);
  return [...(facets?.split ?? []), ...(facets?.both ?? [])];
}

/** Folds the three reads into figures per key (a day, or ALL), keeping only the asked platforms in the totals. */
function fold(
  keys: Map<string, ObservedFigures>,
  platforms: readonly DownloadPlatform[],
  reads: { installs: Awaited<ReturnType<typeof installsBy>>; users: Awaited<ReturnType<typeof registrationsBy>>; active: ActiveRow[] }
) {
  const at = (key: string): ObservedFigures => {
    const found = keys.get(key);
    if (found) return found;
    const made = emptyObserved();
    keys.set(key, made);
    return made;
  };
  const wants = (p: DownloadPlatform) => platforms.includes(p);
  for (const row of reads.installs) {
    const fig = at(row._id.d);
    const platform: DownloadPlatform = row._id.p === 'ios' ? 'IOS' : 'ANDROID';
    if (platform === 'IOS') fig.first_opens_ios += row.n;
    else fig.first_opens_android += row.n;
    if (wants(platform)) fig.first_opens += row.n;
  }
  const onlyIos = platforms.length === 1 && wants('IOS');
  const registrationsOf = (row: { n: number; ios: number; android: number }) => {
    if (platforms.length !== 1) return row.n;
    return onlyIos ? row.ios : row.android;
  };
  for (const row of reads.users) {
    const fig = at(row._id);
    fig.registrations_android = row.android;
    fig.registrations_ios = row.ios;
    fig.registrations_app = row.app;
    fig.registrations = registrationsOf(row);
    fig.phone_verified = row.verified;
  }
  for (const row of reads.active) {
    const fig = at(row._id.d);
    if (row._id.p === 'android') [fig.active_users_android, fig.active_installations_android] = [row.users, row.devices];
    else if (row._id.p === 'ios') [fig.active_users_ios, fig.active_installations_ios] = [row.users, row.devices];
    else if (platforms.length === 2) [fig.active_users, fig.active_installations] = [row.users, row.devices];
  }
  if (platforms.length === 1) {
    const one = wants('IOS') ? 'ios' : 'android';
    for (const fig of keys.values()) {
      fig.active_users = fig[`active_users_${one}`];
      fig.active_installations = fig[`active_installations_${one}`];
    }
  }
  return keys;
}

/** Duncit's own figures over a range of the admin's days: one total, or one per day when \`perDay\`. */
export async function observedFigures(
  range: DayRange,
  platforms: readonly DownloadPlatform[],
  zone: string,
  perDay = false
): Promise<Map<string, ObservedFigures>> {
  const bounds = instantsOf(range, zone);
  const [installs, users, active] = await Promise.all([
    installsBy(bounds, zone, perDay),
    registrationsBy(bounds, zone, perDay),
    activeBy(bounds, zone, perDay),
  ]);
  return fold(new Map(), platforms, { installs, users, active });
}

/** Everything Duncit has observed, ever. Active counts are null: they belong to a period. */
export async function observedLifetime(platforms: readonly DownloadPlatform[], zone: string): Promise<ObservedFigures> {
  const [installs, users] = await Promise.all([installsBy(null, zone, false), registrationsBy(null, zone, false)]);
  const figures = emptyObserved(true);
  fold(new Map([[ALL, figures]]), platforms, { installs, users, active: [] });
  return figures;
}

export const OBSERVED_TOTAL = ALL;
